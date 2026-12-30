import { ApiProperty } from '@nestjs/swagger';
import { IsBoolean } from 'class-validator';
import { IsBoundedId } from '@/common/decorators/is-bounded-id.decorator';

export class InventoryAccountantParamDto {
  @IsBoundedId()
  userId!: string;
}

export class SetAccountantDto {
  @ApiProperty({
    description:
      'Grant or revoke inventory access for an active teacher (Admin only)',
  })
  @IsBoolean()
  isAccountant!: boolean;
}
