import { IsBoundedId } from '@/common/decorators/is-bounded-id.decorator';

export class PeriodIdParamDto {
  @IsBoundedId()
  id!: string;
}
