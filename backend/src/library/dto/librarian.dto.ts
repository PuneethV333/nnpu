import { ApiProperty } from '@nestjs/swagger';
import { IsBoolean } from 'class-validator';
import { IsBoundedId } from '@/common/decorators/is-bounded-id.decorator';

export class SetLibrarianDto {
  @ApiProperty({ example: true })
  @IsBoolean()
  isLibrarian!: boolean;
}

export class LibrarianUserParamDto {
  @IsBoundedId()
  userId!: string;
}
