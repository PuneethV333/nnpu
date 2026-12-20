import { ApiProperty } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { DayType } from '@/generated/prisma';
import { IsEnum, IsOptional, IsString, MaxLength } from 'class-validator';

const trimLabel = ({ value }: { value: unknown }): unknown =>
  typeof value === 'string' ? value.trim() : value;

export class UpdateCalendarDayDto {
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
