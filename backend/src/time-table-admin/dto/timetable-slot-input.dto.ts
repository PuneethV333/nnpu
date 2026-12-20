import { ApiProperty } from '@nestjs/swagger';
import { IsBoundedId } from '@/common/decorators/is-bounded-id.decorator';
import { SecondLanguage, Week } from '@/generated/prisma';
import { IsEnum, IsOptional } from 'class-validator';

export class TimetableSlotInputDto {
  @ApiProperty({ enum: Week })
  @IsEnum(Week)
  day!: Week;

  @ApiProperty({ example: 'clx1234567890abcdefghijk' })
  @IsBoundedId()
  periodId!: string;

  @ApiProperty({ example: 'clx1234567890abcdefghijk' })
  @IsBoundedId()
  subjectId!: string;

  @ApiProperty({ required: false, nullable: true })
  @IsOptional()
  @IsBoundedId()
  teacherId?: string | null;

  @ApiProperty({ required: false, nullable: true })
  @IsOptional()
  @IsBoundedId()
  combinationId?: string | null;

  @ApiProperty({ required: false, nullable: true, enum: SecondLanguage })
  @IsOptional()
  @IsEnum(SecondLanguage)
  language?: SecondLanguage | null;
}
