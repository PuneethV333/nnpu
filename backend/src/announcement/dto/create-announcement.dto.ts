import { ApiProperty } from '@nestjs/swagger';
import {
  IsBoolean,
  IsDateString,
  IsEnum,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
} from 'class-validator';
import { AnnouncementTypes } from '@/generated/prisma';
import { IsBoundedId } from '@/common/decorators/is-bounded-id.decorator';

/**
 * Who an announcement is addressed to.
 *
 * `Global`  -> schoolId=null, sectionId=null, visible to every authenticated user.
 * `School`  -> the author's own school, all sections.
 * `Section` -> one section; `sectionId` is then required.
 *
 * Mirrors the read-side audience filter (`audienceWhere`), which treats
 * `schoolId: null` as a genuinely global post.
 */
export enum AnnouncementAudience {
  Global = 'Global',
  School = 'School',
  Section = 'Section',
}

export class CreateAnnouncementDto {
  @ApiProperty({ example: 'Holiday notice' })
  @IsString()
  @MinLength(1)
  @MaxLength(200)
  title!: string;

  // FCM rejects a push whose payload exceeds its size limit with
  // `messaging/invalid-argument`, and that error applies to the whole
  // multicast, not to one bad token. Keeping the stored body near the push
  // budget means an announcement cannot be long enough to fail delivery for
  // every recipient.
  @ApiProperty({
    example: 'School will be closed on 15th October.',
    maxLength: 1000,
  })
  @IsString()
  @MinLength(1)
  @MaxLength(1000)
  body!: string;

  @ApiProperty({ enum: AnnouncementTypes, example: AnnouncementTypes.Holiday })
  @IsEnum(AnnouncementTypes)
  type!: AnnouncementTypes;

  @ApiProperty({ default: false })
  @IsOptional()
  @IsBoolean()
  isPinned?: boolean;

  @ApiProperty({
    required: false,
    description:
      'ISO 8601 instant when the exam period ends. Required for Exam announcements; the post is pinned until then.',
    example: '2026-12-25T18:29:59.999Z',
  })
  @IsOptional()
  @IsDateString()
  examEndsAt?: string;

  @ApiProperty({
    enum: AnnouncementAudience,
    example: AnnouncementAudience.School,
    default: AnnouncementAudience.School,
  })
  @IsEnum(AnnouncementAudience)
  audience!: AnnouncementAudience;

  @ApiProperty({
    example: 'clx1234567890abcdefghijk',
    description: 'Required when audience is Section.',
    required: false,
  })
  @IsOptional()
  @IsBoundedId()
  sectionId?: string;
}
