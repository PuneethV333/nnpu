import { ApiProperty } from '@nestjs/swagger';
import { IsOptional, IsString, MaxLength } from 'class-validator';

export class VoidPendingPaymentDto {
  @ApiProperty({
    required: false,
    description: 'Optional reason for voiding the stuck pending payment.',
    example: 'Order amount outdated after partial cash payment',
  })
  @IsOptional()
  @IsString()
  @MaxLength(200)
  reason?: string;
}
