import { Transform } from 'class-transformer';
import { IsBoolean, IsObject, IsOptional, IsString, Matches } from 'class-validator';

export class CreateWrapDto {
  @IsObject()
  data!: Record<string, unknown>;

  @IsOptional()
  @IsBoolean()
  twinOptIn?: boolean;

  /** ISO 3166-1 alpha-2, shown anonymously to audio twins. */
  @IsOptional()
  @IsString()
  @Matches(/^[A-Za-z]{2}$/, { message: 'country must be an ISO 3166-1 alpha-2 code' })
  @Transform(({ value }) => (typeof value === 'string' ? value.toUpperCase() : value))
  country?: string;
}
