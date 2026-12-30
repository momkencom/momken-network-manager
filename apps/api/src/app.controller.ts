import { Controller, Get } from "@nestjs/common";
import { Public } from "./auth/auth.decorators";

@Controller("health")
export class AppController {
  @Public()
  @Get()
  health() { return { status: "ok", service: "mnm-api" }; }
}
