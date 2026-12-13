export interface AIMessage {
  role: 'user' | 'assistant' | 'system';
  content: string;
}

export interface AIResponse {
  content: string;
  usage?: {
    inputTokens?: number;
    outputTokens?: number;
  };
}

export interface AIProvider {
  generateResponse(input: {
    systemPrompt: string;
    messages: AIMessage[];
    context?: Record<string, unknown>;
  }): Promise<AIResponse>;
}
