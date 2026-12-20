import { ApiProperty } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { ArrayMaxSize, IsArray, ValidateNested } from 'class-validator';
import { TimetableSlotInputDto } from './timetable-slot-input.dto';

/**
 * Replaces the section's whole weekly grid. An empty array is valid and clears
 * the grid; a larger cap prevents one request from writing an unbounded week.
 */
export class PutSectionSlotsDto {
  @ApiProperty({ type: [TimetableSlotInputDto] })
  @IsArray()
  @ArrayMaxSize(200)
  @ValidateNested({ each: true })
  @Type(() => TimetableSlotInputDto)
  slots!: TimetableSlotInputDto[];
}
