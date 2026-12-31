import { IsEmail, IsIn, IsOptional, IsString, MaxLength, MinLength } from "class-validator";

export class CreateCustomerUserDto {
  @IsEmail() @MaxLength(254)
  email!: string;
  @IsString() @MinLength(12) @MaxLength(128)
  password!: string;
  @IsOptional()
  @IsIn(["client_admin", "operator", "viewer"])
  role?: "client_admin" | "operator" | "viewer";
}

export class LoginDto {
  @IsEmail() @MaxLength(254)
  email!: string;
  @IsString() @MinLength(1) @MaxLength(128)
  password!: string;
}

export class UpdateCustomerUserStatusDto {
  @IsString()
  @IsIn(["active", "disabled"])
  status!: "active" | "disabled";
}

export class ChangePasswordDto {
  @IsString() @MinLength(1) @MaxLength(128)
  currentPassword!: string;
  @IsString() @MinLength(12) @MaxLength(128)
  newPassword!: string;
}
