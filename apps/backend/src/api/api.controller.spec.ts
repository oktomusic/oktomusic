import type { ConfigType } from "@nestjs/config";
import { describe, it, expect, beforeEach, vi } from "vitest";

import oidcConfig from "../config/definitions/oidc.config";
import { ApiController } from "./api.controller";

// Mock ESM package
vi.mock("@oktomusic/api-schemas", () => ({
  ApiInfoResJSONSchema: {},
}));

describe("ApiController", () => {
  let apiController: ApiController;

  beforeEach(() => {
    const oidcValue = {
      issuer: "https://issuer.example.com",
      clientId: "client-123",
    } as ConfigType<typeof oidcConfig>;

    apiController = new ApiController(oidcValue);
  });

  describe("info", () => {
    it("should return backend info", () => {
      expect(apiController.getInfo()).toEqual({
        version: "0.0.1",
        oidc: {
          issuer: "https://issuer.example.com",
          client_id: "client-123",
        },
      });
    });
  });
});
