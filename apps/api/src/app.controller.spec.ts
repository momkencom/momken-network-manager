import { AppController } from "./app.controller";

describe("AppController", () => {
  it("reports the API as healthy", () => {
    expect(new AppController().health()).toEqual({
      status: "ok",
      service: "mnm-api"
    });
  });
});
