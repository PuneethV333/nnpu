import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  MaxLength,
  Min,
} from 'class-validator';
import { BookCopyStatus } from '@/generated/prisma';
import { IsBoundedId } from '@/common/decorators/is-bounded-id.decorator';
import { IsDateOnly } from '@/common/decorators/is-date-only.decorator';

const trimString = ({ value }: { value: unknown }): unknown =>
  typeof value === 'string' ? value.trim() : value;

export class CreateBookCopyDto {
  @ApiProperty({ example: 'ACC-0001' })
  @IsBoundedId()
  accessionNumber!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Transform(trimString)
  @IsString()
  @MaxLength(64)
  shelf?: string;

  @ApiPropertyOptional({ description: 'Whole rupees' })
  @IsOptional()
  @IsInt()
  @Min(0)
  price?: number;

  @ApiPropertyOptional({ example: '2026-01-15' })
  @IsOptional()
  @IsDateOnly()
  acquiredAt?: string;
}

export class UpdateBookCopyDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsBoundedId()
  accessionNumber?: string;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @Transform(trimString)
  @IsString()
  @MaxLength(64)
  shelf?: string | null;

  @ApiPropertyOptional({ nullable: true, description: 'Whole rupees' })
  @IsOptional()
  @IsInt()
  @Min(0)
  price?: number | null;

  @ApiPropertyOptional({ nullable: true, example: '2026-01-15' })
  @IsOptional()
  @IsDateOnly()
  acquiredAt?: string | null;

  @ApiPropertyOptional({
    enum: BookCopyStatus,
    description:
      'Staff can repair (set Available), withdraw, damage or mark a copy lost; Issued/OnHold are driven by loan/reservation flows',
  })
  @IsOptional()
  @IsEnum(BookCopyStatus)
  status?: BookCopyStatus;
}

export class BookCopyParamDto {
  @IsBoundedId()
  id!: string;

  @IsBoundedId()
  copyId!: string;
}
