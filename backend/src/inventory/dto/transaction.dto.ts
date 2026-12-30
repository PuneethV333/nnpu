import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  IsDateString,
  IsEnum,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  NotEquals,
} from 'class-validator';
import { IsBoundedId } from '@/common/decorators/is-bounded-id.decorator';
import { InventoryTransactionType } from '@/generated/prisma';

const trimString = ({ value }: { value: unknown }): unknown =>
  typeof value === 'string' ? value.trim() : value;

const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;

export class InventoryTransactionQueryDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsBoundedId()
  itemId?: string;

  @ApiPropertyOptional({ enum: InventoryTransactionType })
  @IsOptional()
  @IsEnum(InventoryTransactionType)
  type?: InventoryTransactionType;

  @ApiPropertyOptional({
    description: 'Matches issued-to or recorded-by user id',
  })
  @IsOptional()
  @IsBoundedId()
  personId?: string;

  @ApiPropertyOptional({ description: 'Matches the room/area id' })
  @IsOptional()
  @IsBoundedId()
  locationId?: string;

  @ApiPropertyOptional({ example: '2026-12-01' })
  @IsOptional()
  @Matches(DATE_ONLY, {
    message: 'from must be a calendar date formatted as YYYY-MM-DD',
  })
  @IsDateString()
  from?: string;

  @ApiPropertyOptional({ example: '2026-12-31' })
  @IsOptional()
  @Matches(DATE_ONLY, {
    message: 'to must be a calendar date formatted as YYYY-MM-DD',
  })
  @IsDateString()
  to?: string;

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

export class InventorySummaryQueryDto {
  @ApiPropertyOptional({ example: '2026-12-01' })
  @IsOptional()
  @Matches(DATE_ONLY, {
    message: 'from must be a calendar date formatted as YYYY-MM-DD',
  })
  @IsDateString()
  from?: string;

  @ApiPropertyOptional({ example: '2026-12-31' })
  @IsOptional()
  @Matches(DATE_ONLY, {
    message: 'to must be a calendar date formatted as YYYY-MM-DD',
  })
  @IsDateString()
  to?: string;
}

export class PurchaseInventoryDto {
  @ApiProperty()
  @IsBoundedId()
  itemId!: string;

  @ApiProperty({ example: 10 })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(1_000_000_000)
  quantity!: number;

  @ApiPropertyOptional({ description: 'Whole rupees per unit' })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(1_000_000_000)
  unitCost?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @Transform(trimString)
  @IsString()
  @MaxLength(150)
  vendorName?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Transform(trimString)
  @IsString()
  @MaxLength(100)
  billNumber?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Transform(trimString)
  @IsString()
  @MaxLength(500)
  note?: string;

  @ApiProperty({ example: 'c0ffee00-0000-4000-8000-000000000000' })
  @Transform(trimString)
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  requestId!: string;
}

export class IssueInventoryDto {
  @ApiProperty()
  @IsBoundedId()
  itemId!: string;

  @ApiProperty({ example: 1 })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(1_000_000_000)
  quantity!: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoundedId()
  issuedToId?: string;

  @ApiPropertyOptional({ description: 'Active room/area holding the units' })
  @IsOptional()
  @IsBoundedId()
  locationId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Transform(trimString)
  @IsString()
  @MaxLength(500)
  note?: string;

  @ApiProperty({ example: 'c0ffee00-0000-4000-8000-000000000000' })
  @Transform(trimString)
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  requestId!: string;
}

export class ReturnInventoryDto {
  @ApiProperty({ description: 'The Issue transaction being returned against' })
  @IsBoundedId()
  issueId!: string;

  @ApiProperty({ example: 1 })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(1_000_000_000)
  quantity!: number;

  @ApiPropertyOptional()
  @IsOptional()
  @Transform(trimString)
  @IsString()
  @MaxLength(500)
  note?: string;

  @ApiProperty({ example: 'c0ffee00-0000-4000-8000-000000000000' })
  @Transform(trimString)
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  requestId!: string;
}

export class WriteOffInventoryDto {
  @ApiProperty()
  @IsBoundedId()
  itemId!: string;

  @ApiProperty({ example: 1 })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(1_000_000_000)
  quantity!: number;

  @ApiProperty({ example: 'Broken beyond repair' })
  @Transform(trimString)
  @IsString()
  @IsNotEmpty()
  @MaxLength(500)
  note!: string;

  @ApiProperty({ example: 'c0ffee00-0000-4000-8000-000000000000' })
  @Transform(trimString)
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  requestId!: string;
}

export class AdjustInventoryDto {
  @ApiProperty()
  @IsBoundedId()
  itemId!: string;

  @ApiProperty({
    example: -2,
    description:
      'Signed non-zero quantity; opening stock is a positive adjustment',
  })
  @Type(() => Number)
  @IsInt()
  @NotEquals(0)
  @Min(-1_000_000_000)
  @Max(1_000_000_000)
  quantity!: number;

  @ApiProperty({ example: 'Opening stock' })
  @Transform(trimString)
  @IsString()
  @IsNotEmpty()
  @MaxLength(500)
  note!: string;

  @ApiProperty({ example: 'c0ffee00-0000-4000-8000-000000000000' })
  @Transform(trimString)
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  requestId!: string;
}
