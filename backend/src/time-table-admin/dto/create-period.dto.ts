import { ApiProperty } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  IsBoolean,
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  Matches,
  Min,
} from 'class-validator';
import { Stream } from '@/generated/prisma';

/** Strict 24-hour wall-clock time, as stored in `Period.startTime/endTime`. */
export const HH_MM_PATTERN = /^([01]\d|2[0-3]):[0-5]\d$/;

const trim = ({ value }: { value: unknown }): unknown =>
  typeof value === 'string' ? value.trim() : value;

export class CreatePeriodDto {
  @ApiProperty({ enum: Stream })
  @IsEnum(Stream)
  stream!: Stream;

  @ApiProperty({ example: 1, minimum: 1 })
  @IsInt()
  @Min(1)
  order!: number;

  @ApiProperty({ example: '08:00' })
  @IsString()
  @Matches(HH_MM_PATTERN, {
    message: 'startTime must be a valid HH:MM time (00:00-23:59)',
  })
  startTime!: string;

  @ApiProperty({ example: '08:45' })
  @IsString()
  @Matches(HH_MM_PATTERN, {
    message: 'endTime must be a valid HH:MM time (00:00-23:59)',
  })
  endTime!: string;

  @ApiProperty({ required: false, default: false })
  @IsOptional()
  @IsBoolean()
  isBreak?: boolean;

  @ApiProperty({ required: false, nullable: true })
  @IsOptional()
  @Transform(trim)
  @IsString()
  label?: string | null;
}
