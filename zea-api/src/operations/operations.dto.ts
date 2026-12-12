import { IsString, IsInt, IsOptional, Min, IsDateString } from 'class-validator';

export class CreateOperationDto {
  @IsString() accountId!: string;
  @IsOptional() @IsString() categoryId?: string;
  @IsString() type!: string;
  @IsInt() @Min(1) amount!: number;
  @IsString() description!: string;
  @IsOptional() @IsString() nature?: string;
  @IsOptional() @IsDateString() date?: string;
  @IsOptional() @IsString() transferToAccountId?: string;
}
