import { ApiProperty } from '@nestjs/swagger';
import { IsBoundedId } from '@/common/decorators/is-bounded-id.decorator';

export class CreateReservationDto {
  @ApiProperty({ description: 'Book id' })
  @IsBoundedId()
  bookId!: string;
}
