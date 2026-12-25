import { ApiProperty } from '@nestjs/swagger';
import { IsBoundedId } from '@/common/decorators/is-bounded-id.decorator';

/** Route param for the admin student-performance lookup. */
export class StudentPerformanceParamDto {
  @ApiProperty({ example: 'nnpu1SB26KA018' })
  @IsBoundedId()
  authId!: string;
}
