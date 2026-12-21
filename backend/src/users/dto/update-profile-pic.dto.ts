import { ApiProperty } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsString, Matches, MaxLength } from 'class-validator';
import { CLOUDINARY_DELIVERY_URL } from '@/common/utils/cloudinary-url.util';

/** Body for `PATCH /users/me/profile-pic`. */
export class UpdateProfilePicDto {
  @ApiProperty({
    example:
      'https://res.cloudinary.com/demo/image/upload/v1700000000/profile-pics/abc123.jpg',
    description:
      'Cloudinary secure_url from the unsigned upload the app performed',
  })
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  // Bounded before the pattern runs: the column is unbounded text, and a
  // megabyte-long "URL" is a cheap way to bloat every row that reads it.
  @MaxLength(2048)
  @Matches(CLOUDINARY_DELIVERY_URL, {
    message: 'url must be a Cloudinary image delivery URL (res.cloudinary.com)',
  })
  url!: string;
}
