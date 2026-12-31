import { IsEmail, IsString, MaxLength, MinLength } from "class-validator";

export class CreateCustomerUserDto {
  @IsEmail() @MaxLength(254)
  email!: string;
  @IsString() @MinLength(12) @MaxLength(128)
  password!: string;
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
