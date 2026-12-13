import { Injectable, Logger } from '@nestjs/common';
import { AIProvider, AIMessage, AIResponse } from './ai-provider.interface';

@Injectable()
export class GeminiProvider implements AIProvider {
  private readonly logger = new Logger(GeminiProvider.name);
  private readonly apiKey = process.env.GEMINI_API_KEY;
  private readonly model = process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite';

  constructor() {
    if (this.apiKey) {
      this.logger.log(`Gemini ready: model=${this.model}`);
    } else {
      this.logger.warn('No GEMINI_API_KEY — Coach runs in local mode');
    }
  }

  get isAvailable(): boolean {
    return !!this.apiKey;
  }

  async generateResponse(input: {
    systemPrompt: string;
    messages: AIMessage[];
    context?: Record<string, unknown>;
  }): Promise<AIResponse> {
    if (!this.apiKey) {
      return { content: 'Le Coach fonctionne en mode local. Configurez une clé API pour des réponses enrichies.' };
    }

    const url = `https://generativelanguage.googleapis.com/v1beta/models/${this.model}:generateContent?key=${this.apiKey}`;

    const contents = input.messages.map((msg) => ({
      role: msg.role === 'assistant' ? 'model' : 'user',
      parts: [{ text: msg.content }],
    }));

    const body = {
      systemInstruction: {
        parts: [{ text: input.systemPrompt }],
      },
      contents,
      generationConfig: {
        maxOutputTokens: 2048,
        temperature: 0.7,
        topP: 0.9,
      },
    };

    try {
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });

      if (!res.ok) {
        const errorBody = await res.text();
        this.logger.warn(`Gemini API error ${res.status}: ${errorBody.slice(0, 200)}`);
        return { content: '' };
      }

      const data = await res.json();
      const text = data.candidates?.[0]?.content?.parts?.[0]?.text ?? '';
      const usage = data.usageMetadata;

      return {
        content: text,
        usage: usage ? {
          inputTokens: usage.promptTokenCount,
          outputTokens: usage.candidatesTokenCount,
        } : undefined,
      };
    } catch (err) {
      this.logger.error('Gemini API call failed', err);
      return { content: '' };
    }
  }
}
