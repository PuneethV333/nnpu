import { Body, Controller, Post, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { JwtAuthGuard } from '@/auth/guard/jwt-auth.guard';
import { RolesGuard } from '@/auth/guard/roles.guard';
import { Roles } from '@/auth/decorators/roles.decorator';
import { YearSetupService } from './year-setup.service';
import { SetupYearDto } from './dto/setup-year.dto';

@ApiTags('academic-years')
@ApiBearerAuth()
@Controller('academic-years')
export class YearSetupController {
  constructor(private readonly yearSetupService: YearSetupService) {}

  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('Admin')
  @Post('setup')
  @Throttle({ default: { limit: 5, ttl: 60000 } })
  @ApiOperation({
    summary:
      'Set up the next academic year, 1st PUC sections, optional copied staffing, and calendar days',
  })
  setupYear(@Body() dto: SetupYearDto) {
    return this.yearSetupService.setupYear(dto);
  }
}
