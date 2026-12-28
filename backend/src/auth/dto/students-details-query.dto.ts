import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsOptional, IsString } from 'class-validator';
import { IsBoundedId } from '@/common/decorators/is-bounded-id.decorator';

/**
 * Query for `GET /auth/students-details`.
 *
 * `sectionId` was previously a bare `@Query('sectionId')` parameter. When it was
 * omitted it arrived as `undefined`, and Prisma omits undefined keys from a
 * `where` clause — so the filter silently vanished and the endpoint returned
 * every active student in the school to any teacher. Making it required turns
 * that into a 400 instead.
 */
export class StudentsDetailsQueryDto {
  @ApiProperty({ description: 'Section whose students are requested' })
  @IsString()
  @IsNotEmpty()
  readonly sectionId!: string;

  @ApiProperty({
    required: false,
    description:
      'When set, only active students enrolled in this subject are returned',
  })
  @IsOptional()
  @IsBoundedId()
  readonly subjectId?: string;
}
