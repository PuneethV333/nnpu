import { ApiProperty } from '@nestjs/swagger';
import { IsDateOnly } from '@/common/decorators/is-date-only.decorator';

export class CalendarDateParamDto {
  @ApiProperty({ example: '2026-06-01' })
  @IsDateOnly()
  date!: string;
}
