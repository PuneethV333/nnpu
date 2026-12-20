import { IsBoundedId } from '@/common/decorators/is-bounded-id.decorator';

export class TimetableSectionIdParamDto {
  @IsBoundedId()
  sectionId!: string;
}
