import { Body, Controller, Get, HttpCode, HttpStatus, Param, Patch, Post, Req } from "@nestjs/common";
import type { Request } from "express";
import { AuthenticatedUser, CurrentUser, Public, Roles } from "./auth.decorators";
import { ChangePasswordDto, CreateCustomerUserDto, LoginDto, UpdateCustomerUserStatusDto } from "./auth.dto";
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

  @Patch("me/password")
  changePassword(
    @Body() input: ChangePasswordDto,
    @CurrentUser() user: AuthenticatedUser,
    @Req() request: Request
  ) {
    return this.auth.changePassword(user.userId, input, request.ip ?? null);
  }

  @Roles("global_admin")
  @Get("users")
  listCustomerUsers() {
    return this.auth.listCustomerUsers();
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

  @Roles("global_admin")
  @Patch("users/:id/status")
  updateCustomerUserStatus(
    @Param("id") id: string,
    @Body() input: UpdateCustomerUserStatusDto,
    @CurrentUser() actor: AuthenticatedUser,
    @Req() request: Request
  ) {
    return this.auth.updateCustomerUserStatus(id, input.status, actor, request.ip ?? null);
  }
}
