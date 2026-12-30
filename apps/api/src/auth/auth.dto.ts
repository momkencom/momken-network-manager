import { IsEmail, IsString, Matches, MaxLength, MinLength } from "class-validator";

const tenantSlugPattern = /^[a-z0-9](?:[a-z0-9-]{1,48}[a-z0-9])$/;

export class RegisterDto {
  @IsString() @MinLength(2) @MaxLength(120)
  organizationName!: string;
  @IsString() @Matches(tenantSlugPattern)
  tenantSlug!: string;
  @IsEmail() @MaxLength(254)
  email!: string;
  @IsString() @MinLength(12) @MaxLength(128)
  password!: string;
}

export class LoginDto {
  @IsString() @Matches(tenantSlugPattern)
  tenantSlug!: string;
  @IsEmail() @MaxLength(254)
  email!: string;
  @IsString() @MinLength(1) @MaxLength(128)
  password!: string;
}
