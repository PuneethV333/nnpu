import { IsIn, IsOptional } from 'class-validator';

/**
 * `academicYear=current` narrows a section list to the academic year containing
 * today. Omitting it keeps the endpoint's historical behaviour:
 * `/sections` returns every year, `/sections/mine` defaults to the current year.
 */
export class SectionsQueryDto {
  @IsOptional()
  @IsIn(['current', 'all'])
  academicYear?: 'current' | 'all';
}
