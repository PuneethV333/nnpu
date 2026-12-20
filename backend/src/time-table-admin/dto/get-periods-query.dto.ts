import { ApiProperty } from '@nestjs/swagger';
import { IsEnum, IsOptional } from 'class-validator';
import { Stream } from '@/generated/prisma';

export class GetPeriodsQueryDto {
  @ApiProperty({ required: false, enum: Stream })
  @IsOptional()
  @IsEnum(Stream)
  stream?: Stream;
}
