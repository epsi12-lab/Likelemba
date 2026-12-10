import { IsOptional, IsString, IsUrl, Length } from 'class-validator';
import { Transform } from 'class-transformer';

export class UpdateProfileDto {
  @IsOptional()
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  @Length(2, 80)
  full_name?: string;

  @IsOptional()
  @IsUrl({ protocols: ['https'], require_protocol: true })
  profile_photo_url?: string;
}
