import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayNotEmpty,
  IsArray,
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { IsBoundedId } from '@/common/decorators/is-bounded-id.decorator';

const trimString = ({ value }: { value: unknown }): unknown =>
  typeof value === 'string' ? value.trim() : value;

const trimStringArray = ({ value }: { value: unknown }): unknown => {
  if (!Array.isArray(value)) return value;
  return (value as unknown[]).map((item: unknown) =>
    typeof item === 'string' ? item.trim() : item,
  );
};

export class BookQueryDto {
  @ApiPropertyOptional({
    description: 'Matches title, any author, or ISBN (case-insensitive)',
  })
  @IsOptional()
  @Transform(trimString)
  @IsString()
  @MaxLength(120)
  search?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Transform(trimString)
  @IsString()
  @MaxLength(120)
  title?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Transform(trimString)
  @IsString()
  @MaxLength(120)
  author?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Transform(trimString)
  @IsString()
  @MaxLength(64)
  isbn?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoundedId()
  categoryId?: string;

  @ApiPropertyOptional({ default: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number;

  @ApiPropertyOptional({ default: 20, maximum: 100 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  pageSize?: number;
}

export class CreateCategoryDto {
  @ApiProperty({ example: 'Science Fiction' })
  @Transform(trimString)
  @IsString()
  @MaxLength(100)
  name!: string;
}

export class UpdateCategoryDto {
  @ApiProperty({ example: 'Science Fiction' })
  @Transform(trimString)
  @IsString()
  @MaxLength(100)
  name!: string;
}

export class CreateBookDto {
  @ApiProperty({ example: 'A Brief History of Time' })
  @Transform(trimString)
  @IsString()
  @MaxLength(300)
  title!: string;

  @ApiProperty({ example: ['Stephen Hawking'], type: [String] })
  @Transform(trimStringArray)
  @IsArray()
  @ArrayNotEmpty()
  @ArrayMaxSize(50)
  @IsString({ each: true })
  @MaxLength(150, { each: true })
  authors!: string[];

  @ApiPropertyOptional({ example: '9780553380163' })
  @IsOptional()
  @Transform(trimString)
  @IsString()
  @MaxLength(64)
  isbn?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Transform(trimString)
  @IsString()
  @MaxLength(200)
  publisher?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Transform(trimString)
  @IsString()
  @MaxLength(50)
  edition?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Transform(trimString)
  @IsString()
  @MaxLength(50)
  language?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoundedId()
  categoryId?: string | null;
}

export class UpdateBookDto {
  @ApiPropertyOptional()
  @IsOptional()
  @Transform(trimString)
  @IsString()
  @MaxLength(300)
  title?: string;

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @Transform(trimStringArray)
  @IsArray()
  @ArrayNotEmpty()
  @ArrayMaxSize(50)
  @IsString({ each: true })
  @MaxLength(150, { each: true })
  authors?: string[];

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @Transform(trimString)
  @IsString()
  @MaxLength(64)
  isbn?: string | null;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @Transform(trimString)
  @IsString()
  @MaxLength(200)
  publisher?: string | null;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @Transform(trimString)
  @IsString()
  @MaxLength(50)
  edition?: string | null;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @Transform(trimString)
  @IsString()
  @MaxLength(50)
  language?: string | null;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @IsBoundedId()
  categoryId?: string | null;
}
