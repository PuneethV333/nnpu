import { PartialType } from '@nestjs/swagger';
import { CreatePeriodDto } from './create-period.dto';

/**
 * Every field is optional. The service rejects changing `stream` when any
 * timetable slot already uses the period.
 */
export class UpdatePeriodDto extends PartialType(CreatePeriodDto) {}
