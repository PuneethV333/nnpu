import { ApiProperty } from '@nestjs/swagger';
import { IsOptional, IsString, MaxLength } from 'class-validator';

export class ResolveRefundDto {
  @ApiProperty({
    required: false,
    description:
      'Optional refund reference (e.g. Razorpay refund id or counter receipt note).',
    example: 'rfnd_1234567890',
  })
  @IsOptional()
  @IsString()
  @MaxLength(120)
  reference?: string;
}
