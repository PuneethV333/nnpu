import { ApiProperty } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';
import { IsDateOnly } from '@/common/decorators/is-date-only.decorator';

const trim = ({ value }: { value: unknown }): unknown =>
  typeof value === 'string' ? value.trim() : value;

export class SetupHolidayInputDto {
  @ApiProperty({ example: '2027-01-26' })
  @IsDateOnly()
  date!: string;

  @ApiProperty({ example: 'Republic Day', maxLength: 100 })
  @Transform(trim)
  @IsString()
  @MinLength(1)
  @MaxLength(100)
  label!: string;
}

export class SetupYearDto {
  @ApiProperty({ example: 2027, minimum: 2000, maximum: 2100 })
  @Type(() => Number)
  @IsInt()
  @Min(2000)
  @Max(2100)
  year!: number;

  @ApiProperty({ example: 2, minimum: 0, maximum: 26 })
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(26)
  scienceSections!: number;

  @ApiProperty({ example: 2, minimum: 0, maximum: 26 })
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(26)
  commerceSections!: number;

  @ApiProperty({
    required: false,
    default: true,
    description:
      'Copy subject and active teacher assignments from the previous year matching section (does not copy class teacher).',
  })
  @IsOptional()
  @IsBoolean()
  copyStaffing?: boolean;

  @ApiProperty({
    required: false,
    type: [SetupHolidayInputDto],
    description:
      'Optional custom list of government holidays for the calendar year. When omitted, fixed national holidays (Republic Day, Independence Day, Gandhi Jayanti) are applied.',
  })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(100)
  @ValidateNested({ each: true })
  @Type(() => SetupHolidayInputDto)
  holidays?: SetupHolidayInputDto[];
}
