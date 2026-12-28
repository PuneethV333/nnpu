import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  IsBoolean,
  IsInt,
  IsOptional,
  IsString,
  MaxLength,
  Min,
} from 'class-validator';
import { IsBoundedId } from '@/common/decorators/is-bounded-id.decorator';

const trimString = ({ value }: { value: unknown }): unknown =>
  typeof value === 'string' ? value.trim() : value;

// Query strings arrive as strings, but the global ValidationPipe enables
// implicit conversion, which turns *any* non-empty string (including
// "false") into `true` before this transform sees `value`. Read the raw value
// off the source object instead so `?active=false` means what it says.
const toBoolean = ({
  obj,
  key,
}: {
  obj: Record<string, unknown>;
  key: string;
}): unknown => {
  const value = obj?.[key];
  if (value === undefined || value === null || value === '') return undefined;
  if (value === true || value === 'true') return true;
  if (value === false || value === 'false') return false;
  return value;
};

export class CreateLoanDto {
  @ApiProperty({ example: 'ACC-0001' })
  @Transform(trimString)
  @IsString()
  @MaxLength(64)
  accessionNumber!: string;

  @ApiProperty({ description: 'Borrower User id' })
  @IsBoundedId()
  borrowerId!: string;
}

export class ReturnLoanDto {
  @ApiPropertyOptional({
    description:
      'Whole rupees; when > 0 a Damage fine is added and the copy becomes Damaged',
  })
  @IsOptional()
  @IsInt()
  @Min(1)
  damageAmount?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @Transform(trimString)
  @IsString()
  @MaxLength(500)
  damageNote?: string;
}

export class MarkLoanLostDto {
  @ApiPropertyOptional({
    description:
      'Whole rupees; required only when the copy has no recorded price',
  })
  @IsOptional()
  @IsInt()
  @Min(1)
  amount?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @Transform(trimString)
  @IsString()
  @MaxLength(500)
  note?: string;
}

export class LoanQueryDto {
  @ApiPropertyOptional({ description: 'Borrower User id' })
  @IsOptional()
  @IsBoundedId()
  borrowerId?: string;

  @ApiPropertyOptional({
    description: 'true = unreturned only; false = returned only',
  })
  @IsOptional()
  @Transform(toBoolean)
  @IsBoolean()
  active?: boolean;

  @ApiPropertyOptional({
    description: 'true = active loans past due date in IST',
  })
  @IsOptional()
  @Transform(toBoolean)
  @IsBoolean()
  overdue?: boolean;
}

export class MyLoanQueryDto {
  @ApiPropertyOptional({
    description: 'true = unreturned only; false = returned only',
  })
  @IsOptional()
  @Transform(toBoolean)
  @IsBoolean()
  active?: boolean;

  @ApiPropertyOptional({
    description: 'true = active loans past due date in IST',
  })
  @IsOptional()
  @Transform(toBoolean)
  @IsBoolean()
  overdue?: boolean;
}
