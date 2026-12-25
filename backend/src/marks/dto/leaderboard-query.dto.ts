import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsIn, IsOptional } from 'class-validator';

export const LEADERBOARD_SCOPES = ['section', 'class'] as const;
export type LeaderboardScope = (typeof LEADERBOARD_SCOPES)[number];

/**
 * Query for `GET /marks/assessment/:assessmentId/leaderboard`.
 *
 * `section` ranks only the assessment's own section. `class` expands to every
 * section of the same class + academic year whose assessment matches the same
 * subject, category, name and max marks — i.e. the same exam across sections.
 */
export class LeaderboardQueryDto {
  @ApiPropertyOptional({
    enum: LEADERBOARD_SCOPES,
    default: 'section',
    description: 'section (default) or class-wide ranking',
  })
  @IsOptional()
  @IsIn(LEADERBOARD_SCOPES)
  scope?: LeaderboardScope;
}
