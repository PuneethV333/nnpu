import { ApiProperty } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  ValidateNested,
} from 'class-validator';
import { CalendarDayInputDto } from './calendar-day-input.dto';

export class UpdateYearCalendarDto {
  @ApiProperty({ type: [CalendarDayInputDto] })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(366)
  @ValidateNested({ each: true })
  @Type(() => CalendarDayInputDto)
  days!: CalendarDayInputDto[];
}
