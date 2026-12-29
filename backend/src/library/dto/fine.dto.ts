import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  IsEnum,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
} from 'class-validator';
import { FineReason, FineStatus } from '@/generated/prisma';
import { IsBoundedId } from '@/common/decorators/is-bounded-id.decorator';

const trimString = ({ value }: { value: unknown }): unknown =>
  typeof value === 'string' ? value.trim() : value;

export class FineQueryDto {
  @ApiPropertyOptional({ description: 'Owner User id' })
  @IsOptional()
  @IsBoundedId()
  userId?: string;

  @ApiPropertyOptional({ enum: FineStatus })
  @IsOptional()
  @IsEnum(FineStatus)
  status?: FineStatus;

  @ApiPropertyOptional({ enum: FineReason })
  @IsOptional()
  @IsEnum(FineReason)
  reason?: FineReason;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoundedId()
  loanId?: string;
}

export class PayFineDto {
  @ApiPropertyOptional()
  @IsOptional()
  @Transform(trimString)
  @IsString()
  @MaxLength(500)
  note?: string;
}

export class WaiveFineDto {
  @ApiProperty({ description: 'Required reason for waiving the fine' })
  @Transform(trimString)
  @IsString()
  @IsNotEmpty()
  @MaxLength(500)
  note!: string;
}
