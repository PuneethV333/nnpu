import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  IsEnum,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { IsBoundedId } from '@/common/decorators/is-bounded-id.decorator';
import { InventoryLocationType } from '@/generated/prisma';

const trimString = ({ value }: { value: unknown }): unknown =>
  typeof value === 'string' ? value.trim() : value;

export class CreateInventoryLocationDto {
  @ApiProperty({ example: 'Physics Lab' })
  @Transform(trimString)
  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  name!: string;

  @ApiProperty({ enum: InventoryLocationType, example: 'Lab' })
  @IsEnum(InventoryLocationType)
  type!: InventoryLocationType;
}

export class UpdateInventoryLocationDto {
  @ApiProperty({ example: 'Physics Laboratory' })
  @Transform(trimString)
  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  name!: string;
}

export class PlaceInLocationInventoryDto {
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

export class SendBackFromLocationDto {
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

export class MoveFromLocationDto {
  @ApiProperty()
  @IsBoundedId()
  itemId!: string;

  @ApiProperty({ example: 1 })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(1_000_000_000)
  quantity!: number;

  @ApiProperty({ description: 'Destination room/area id' })
  @IsBoundedId()
  toLocationId!: string;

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

export class WriteOffFromLocationDto {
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
