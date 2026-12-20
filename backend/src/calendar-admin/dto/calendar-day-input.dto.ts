import { ApiProperty } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsDateOnly } from '@/common/decorators/is-date-only.decorator';
import { DayType } from '@/generated/prisma';
import { IsEnum, IsOptional, IsString, MaxLength } from 'class-validator';

const trimLabel = ({ value }: { value: unknown }): unknown =>
  typeof value === 'string' ? value.trim() : value;

export class CalendarDayInputDto {
  @ApiProperty({ example: '2026-06-01' })
  @IsDateOnly()
  date!: string;

  @ApiProperty({ enum: DayType })
  @IsEnum(DayType)
  type!: DayType;

  @ApiProperty({ required: false, nullable: true, maxLength: 100 })
  @IsOptional()
  @Transform(trimLabel)
  @IsString()
  @MaxLength(100)
  label?: string | null;
}
