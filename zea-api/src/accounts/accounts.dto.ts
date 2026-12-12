import { IsString, IsInt, IsOptional, Min } from 'class-validator';

export class CreateAccountDto {
  @IsString() name!: string;
  @IsString() type!: string;
  @IsOptional() @IsString() operator?: string;
  @IsOptional() @IsString() phoneNumber?: string;
  @IsOptional() @IsInt() @Min(0) balance?: number;
}

export class UpdateAccountDto {
  @IsOptional() @IsString() name?: string;
  @IsOptional() @IsInt() @Min(0) balance?: number;
  @IsOptional() @IsString() operator?: string;
  @IsOptional() @IsString() phoneNumber?: string;
}
