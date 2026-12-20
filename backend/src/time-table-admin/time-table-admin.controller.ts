import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Put,
  Query,
  UseGuards,
} from '@nestjs/common';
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
import { TimetableAdminService } from './time-table-admin.service';
import { CreatePeriodDto } from './dto/create-period.dto';
import { GetPeriodsQueryDto } from './dto/get-periods-query.dto';
import { PeriodIdParamDto } from './dto/period-id-param.dto';
import { PutSectionSlotsDto } from './dto/put-section-slots.dto';
import { TimetableSectionIdParamDto } from './dto/timetable-section-id-param.dto';
import { UpdatePeriodDto } from './dto/update-period.dto';

@ApiTags('time-table')
@ApiBearerAuth()
@Controller('time-table')
export class TimetableAdminController {
  constructor(private readonly timetableAdminService: TimetableAdminService) {}

  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('Admin')
  @Get('periods')
  @Throttle({ default: { limit: 60, ttl: 60000 } })
  @ApiOperation({ summary: 'List periods, optionally filtered by stream' })
  getPeriods(@Query() query: GetPeriodsQueryDto) {
    return this.timetableAdminService.getPeriods(query);
  }

  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('Admin')
  @Post('periods')
  @Throttle({ default: { limit: 20, ttl: 60000 } })
  @ApiOperation({ summary: 'Create a period' })
  createPeriod(@Body() dto: CreatePeriodDto) {
    return this.timetableAdminService.createPeriod(dto);
  }

  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('Admin')
  @Patch('periods/:id')
  @Throttle({ default: { limit: 20, ttl: 60000 } })
  @ApiOperation({ summary: 'Update a period' })
  @ApiParam({ name: 'id' })
  updatePeriod(
    @Param() params: PeriodIdParamDto,
    @Body() dto: UpdatePeriodDto,
  ) {
    return this.timetableAdminService.updatePeriod(params.id, dto);
  }

  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('Admin')
  @Delete('periods/:id')
  @Throttle({ default: { limit: 20, ttl: 60000 } })
  @ApiOperation({ summary: 'Delete an unused period' })
  @ApiParam({ name: 'id' })
  deletePeriod(@Param() params: PeriodIdParamDto) {
    return this.timetableAdminService.deletePeriod(params.id);
  }

  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('Admin')
  @Get('sections/:sectionId/editor')
  @Throttle({ default: { limit: 60, ttl: 60000 } })
  @ApiOperation({
    summary: 'Load everything the timetable editor needs for one section',
  })
  @ApiParam({ name: 'sectionId' })
  getEditor(@Param() params: TimetableSectionIdParamDto) {
    return this.timetableAdminService.getEditor(params.sectionId);
  }

  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('Admin')
  @Put('sections/:sectionId/slots')
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  @ApiOperation({
    summary: "Atomically replace a section's whole weekly timetable",
  })
  @ApiParam({ name: 'sectionId' })
  replaceSlots(
    @Param() params: TimetableSectionIdParamDto,
    @Body() dto: PutSectionSlotsDto,
  ) {
    return this.timetableAdminService.replaceSlots(params.sectionId, dto);
  }
}
