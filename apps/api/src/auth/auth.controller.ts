import { Body, Controller, Get, HttpCode, HttpStatus, Post, Req } from "@nestjs/common";
import type { Request } from "express";
import { AuthenticatedUser, CurrentUser, Public, Roles } from "./auth.decorators";
import { CreateCustomerUserDto, LoginDto } from "./auth.dto";
import { AuthService } from "./auth.service";

@Controller("auth")
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  @Public()
  @Post("login")
  @HttpCode(HttpStatus.OK)
  login(@Body() input: LoginDto, @Req() request: Request) {
    return this.auth.login(input, request.ip ?? null);
  }

  @Get("me")
  me(@CurrentUser() user: AuthenticatedUser) {
    return this.auth.me(user.userId);
  }

  @Roles("global_admin")
  @Post("users")
  createCustomerUser(
    @Body() input: CreateCustomerUserDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() request: Request
  ) {
    return this.auth.createCustomerUser(input, actor, request.ip ?? null);
  }
}
