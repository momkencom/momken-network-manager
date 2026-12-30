import { Body, Controller, HttpCode, HttpStatus, Post, Req } from "@nestjs/common";
import type { Request } from "express";
import { Public } from "./auth.decorators";
import { LoginDto, RegisterDto } from "./auth.dto";
import { AuthService } from "./auth.service";

@Controller("auth")
export class AuthController {
  constructor(private readonly auth: AuthService) {}
  @Public()
  @Post("register")
  register(@Body() input: RegisterDto, @Req() request: Request) {
    return this.auth.register(input, request.ip ?? null);
  }
  @Public()
  @Post("login")
  @HttpCode(HttpStatus.OK)
  login(@Body() input: LoginDto, @Req() request: Request) {
    return this.auth.login(input, request.ip ?? null);
  }
}
