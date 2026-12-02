import { Type } from 'class-transformer';
import { ArrayMaxSize, IsArray, IsOptional, IsString, Length, MaxLength, ValidateNested } from 'class-validator';

export const MAX_TRACKS = 200;
export const MAX_ARTISTS = 80;

export class TrackRequestDto {
  @IsString()
  @Length(1, 600)
  key!: string;

  @IsString()
  @Length(1, 300)
  title!: string;

  @IsString()
  @Length(1, 300)
  artist!: string;

  @IsOptional()
  @IsString()
  @MaxLength(300)
  album?: string;
}

export class ArtistRequestDto {
  @IsString()
  @Length(1, 300)
  key!: string;

  @IsString()
  @Length(1, 300)
  name!: string;
}

export class MetadataRequestDto {
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(MAX_TRACKS)
  @ValidateNested({ each: true })
  @Type(() => TrackRequestDto)
  tracks?: TrackRequestDto[];

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(MAX_ARTISTS)
  @ValidateNested({ each: true })
  @Type(() => ArtistRequestDto)
  artists?: ArtistRequestDto[];
}
