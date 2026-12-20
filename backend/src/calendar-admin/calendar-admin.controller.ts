import { Body, Controller, Param, Put, UseGuards } from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiParam,
  ApiTags,
} from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { JwtAuthGuard } from '@/auth/guard/jwt-auth.guard';
import { RolesGuard } from '@/auth/guard/roles.guard';
import { Roles } from '@/auth/decorators/roles.decorator';
import { CalendarAdminService } from './calendar-admin.service';
import { CalendarDateParamDto } from './dto/calendar-date-param.dto';
import { UpdateCalendarDayDto } from './dto/update-calendar-day.dto';
import { UpdateYearCalendarDto } from './dto/update-year-calendar.dto';
import { YearParamDto } from './dto/year-param.dto';

@ApiTags('calendar')
@ApiBearerAuth()
@Controller('calendar')
export class CalendarAdminController {
  constructor(private readonly calendarAdminService: CalendarAdminService) {}

  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('Admin')
  @Put('year/:year')
  @Throttle({ default: { limit: 5, ttl: 60000 } })
  @ApiOperation({
    summary: 'Upsert selected calendar days for a year, writing only changes',
  })
  @ApiParam({ name: 'year' })
  updateYear(
    @Param() params: YearParamDto,
    @Body() dto: UpdateYearCalendarDto,
  ) {
    return this.calendarAdminService.updateYear(params.year, dto);
  }

  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('Admin')
  @Put('days/:date')
  @Throttle({ default: { limit: 20, ttl: 60000 } })
  @ApiOperation({ summary: 'Upsert a single calendar day' })
  @ApiParam({ name: 'date' })
  updateDay(
    @Param() params: CalendarDateParamDto,
    @Body() dto: UpdateCalendarDayDto,
  ) {
    return this.calendarAdminService.updateDay(params.date, dto);
  }
}
