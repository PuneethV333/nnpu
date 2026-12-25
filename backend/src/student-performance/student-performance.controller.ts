import { Controller, Get, Param, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { JwtAuthGuard } from '@/auth/guard/jwt-auth.guard';
import { RolesGuard } from '@/auth/guard/roles.guard';
import { Roles } from '@/auth/decorators/roles.decorator';
import { StudentPerformanceParamDto } from './dto/student-performance-param.dto';
import { StudentPerformanceService } from './student-performance.service';

@ApiTags('student-performance')
@ApiBearerAuth()
@Controller('student-performance')
export class StudentPerformanceController {
  constructor(
    private readonly studentPerformanceService: StudentPerformanceService,
  ) {}

  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('Admin')
  @Get('students')
  @Throttle({ default: { limit: 30, ttl: 60000 } })
  @ApiOperation({
    summary:
      'Active students and sections for the admin student-performance picker',
  })
  getStudentPerformanceRoster() {
    return this.studentPerformanceService.getStudentPerformanceRoster();
  }

  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('Admin')
  @Get(':authId')
  @Throttle({ default: { limit: 60, ttl: 60000 } })
  @ApiOperation({
    summary:
      'Aggregate performance data for one student looked up by auth ID (admin website view)',
  })
  getStudentPerformance(@Param() params: StudentPerformanceParamDto) {
    return this.studentPerformanceService.getStudentPerformance(params.authId);
  }
}
