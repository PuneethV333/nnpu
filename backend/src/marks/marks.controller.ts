import {
  Body,
  Controller,
  Get,
  Param,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { MarksService } from './marks.service';
import { JwtAuthGuard } from '@/auth/guard/jwt-auth.guard';
import { RolesGuard } from '@/auth/guard/roles.guard';
import { Roles } from '@/auth/decorators/roles.decorator';
import { ApiOperation } from '@nestjs/swagger';
import { CreateAssessmentDto } from './dto/create-assessment.dto';
import { CurrentUser } from '@/auth/decorators/current-user.decorator';
import type { JwtPayload } from '@/auth/types/jwt-payload.type';
import { EnterMarksDto } from './dto/enter-marks.dto';
import { ListAssessmentsQueryDto } from './dto/list-assessments-query.dto';
import { MySubjectsQueryDto } from './dto/my-subjects-query.dto';
import { ReportParamsDto } from './dto/report-params.dto';
import { AssessmentMarksParamsDto } from './dto/assessment-marks-params.dto';
import { LeaderboardQueryDto } from './dto/leaderboard-query.dto';
import { MyMarksQueryDto } from './dto/my-marks-query.dto';
import { Throttle } from '@nestjs/throttler';

@Controller('marks')
export class MarksController {
  constructor(private readonly marksService: MarksService) {}

  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('Teacher', 'Admin')
  @Post('assessment')
  @Throttle({ default: { limit: 20, ttl: 60000 } })
  @ApiOperation({
    summary: 'Create an assessment (Unit Test, Mid Term, Final, Internal)',
  })
  createAssessment(
    @Body() dto: CreateAssessmentDto,
    @CurrentUser() user: JwtPayload,
  ) {
    return this.marksService.createAssessment(dto, user);
  }

  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('Teacher', 'Admin')
  @Get('assessment')
  @Throttle({ default: { limit: 60, ttl: 60000 } })
  @ApiOperation({
    summary: 'List assessments for a section (optionally filtered by subject)',
  })
  listAssessments(
    @Query() query: ListAssessmentsQueryDto,
    @CurrentUser() user: JwtPayload,
  ) {
    return this.marksService.listAssessments(
      query.sectionId,
      query.subjectId,
      user,
    );
  }

  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('Teacher', 'Admin')
  @Post('enter')
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  @ApiOperation({ summary: 'Bulk enter/update marks for an assessment' })
  enterMarks(@Body() dto: EnterMarksDto, @CurrentUser() user: JwtPayload) {
    return this.marksService.enterMarks(dto, user);
  }

  @UseGuards(JwtAuthGuard)
  @Get('me')
  @Throttle({ default: { limit: 60, ttl: 60000 } })
  @ApiOperation({
    summary: 'Get my own marks (optionally filtered by subject)',
  })
  getMyMarks(@CurrentUser() user: JwtPayload, @Query() query: MyMarksQueryDto) {
    return this.marksService.getMyMarks(user, query.subjectId);
  }

  @UseGuards(JwtAuthGuard)
  @Get('assessment/:assessmentId/marks')
  @Throttle({ default: { limit: 30, ttl: 60000 } })
  @ApiOperation({
    summary: 'Marks already recorded for one assessment (Teacher/Admin)',
  })
  getAssessmentMarks(
    @Param() params: AssessmentMarksParamsDto,
    @CurrentUser() user: JwtPayload,
  ) {
    return this.marksService.getAssessmentMarks(params.assessmentId, user);
  }

  @UseGuards(JwtAuthGuard)
  @Get('assessment/:assessmentId/leaderboard')
  @Throttle({ default: { limit: 60, ttl: 60000 } })
  @ApiOperation({
    summary:
      'Ranked leaderboard for one assessment, filtered by section (default) or whole class',
  })
  getAssessmentLeaderboard(
    @Param() params: AssessmentMarksParamsDto,
    @Query() query: LeaderboardQueryDto,
    @CurrentUser() user: JwtPayload,
  ) {
    return this.marksService.getAssessmentLeaderboard(
      params.assessmentId,
      user,
      query.scope ?? 'section',
    );
  }

  @UseGuards(JwtAuthGuard)
  @Get('report/:studentId/:subjectId')
  @Throttle({ default: { limit: 30, ttl: 60000 } })
  @ApiOperation({
    summary:
      'Get final report (theory+practical+internal) for a student+subject',
  })
  getFinalReport(
    @Param() params: ReportParamsDto,
    @CurrentUser() user: JwtPayload,
  ) {
    return this.marksService.getFinalReport(
      params.studentId,
      params.subjectId,
      user,
    );
  }

  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('Student')
  @Get('pending')
  @Throttle({ default: { limit: 30, ttl: 60000 } })
  @ApiOperation({
    summary: 'List assessments where the student has no mark entered yet',
  })
  getPendingAssessments(@CurrentUser() user: JwtPayload) {
    return this.marksService.getPendingAssessments(user);
  }

  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('Teacher', 'Admin')
  @Get('my-subjects')
  @ApiOperation({
    summary: 'List subjects the current teacher teaches for a given section',
  })
  getMySubjects(
    @Query() query: MySubjectsQueryDto,
    @CurrentUser() user: JwtPayload,
  ) {
    return this.marksService.getMySubjects(query.sectionId, user);
  }
}
