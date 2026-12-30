import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  IsEnum,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  ValidateIf,
  ValidateNested,
} from 'class-validator';
import { IsBoundedId } from '@/common/decorators/is-bounded-id.decorator';
import { InventoryFineStatus, WriteOffRequestStatus } from '@/generated/prisma';

const trimString = ({ value }: { value: unknown }): unknown =>
  typeof value === 'string' ? value.trim() : value;

export class SetLocationInChargeDto {
  @ApiPropertyOptional({
    nullable: true,
    description:
      'Active teacher user id to put in charge of the room, or null to remove the assignment',
  })
  @ValidateIf((_object, value) => value !== null)
  @IsBoundedId()
  inChargeId!: string | null;
}

export class CreateInventoryFineDto {
  @ApiProperty({ description: 'Active student user id to fine' })
  @IsBoundedId()
  studentId!: string;

  @ApiProperty({ example: 250, description: 'Whole rupees' })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(1_000_000_000)
  amount!: number;
}

export class CreateWriteOffRequestDto {
  @ApiProperty()
  @IsBoundedId()
  locationId!: string;

  @ApiProperty()
  @IsBoundedId()
  itemId!: string;

  @ApiProperty({ example: 1 })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(1_000_000_000)
  quantity!: number;

  @ApiProperty({ example: 'Broken beyond repair' })
  @Transform(trimString)
  @IsString()
  @IsNotEmpty()
  @MaxLength(500)
  reason!: string;

  @ApiProperty({ example: 'c0ffee00-0000-4000-8000-000000000000' })
  @Transform(trimString)
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  requestId!: string;

  @ApiPropertyOptional({
    type: CreateInventoryFineDto,
    description:
      'Optional student fine proposed by the lab in-charge; created only when the request is approved',
  })
  @IsOptional()
  @ValidateNested()
  @Type(() => CreateInventoryFineDto)
  fine?: CreateInventoryFineDto;
}

export class WriteOffRequestQueryDto {
  @ApiPropertyOptional({ enum: WriteOffRequestStatus })
  @IsOptional()
  @IsEnum(WriteOffRequestStatus)
  status?: WriteOffRequestStatus;
}

export class ApproveWriteOffRequestDto {
  @ApiPropertyOptional({ example: 'Confirmed with lab assistant' })
  @IsOptional()
  @Transform(trimString)
  @IsString()
  @MaxLength(500)
  note?: string;
}

export class RejectWriteOffRequestDto {
  @ApiProperty({ example: 'Not actually broken; return to store instead' })
  @Transform(trimString)
  @IsString()
  @IsNotEmpty()
  @MaxLength(500)
  note!: string;
}

export class InventoryStudentQueryDto {
  @ApiPropertyOptional({ example: 'Ananya or nnpu1' })
  @IsOptional()
  @Transform(trimString)
  @IsString()
  @MaxLength(100)
  search?: string;
}

export class InventoryFineQueryDto {
  @ApiPropertyOptional({ enum: InventoryFineStatus })
  @IsOptional()
  @IsEnum(InventoryFineStatus)
  status?: InventoryFineStatus;
}

export class PayInventoryFineDto {
  @ApiPropertyOptional({ example: 'Cash received at the counter' })
  @IsOptional()
  @Transform(trimString)
  @IsString()
  @MaxLength(500)
  note?: string;
}

export class WaiveInventoryFineDto {
  @ApiProperty({ example: 'Student returned the item in usable condition' })
  @Transform(trimString)
  @IsString()
  @IsNotEmpty()
  @MaxLength(500)
  note!: string;
}
