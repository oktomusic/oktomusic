import type { Server } from "node:http";

import { HttpStatus, Logger } from "@nestjs/common";
import type { NestExpressApplication } from "@nestjs/platform-express";
import { Test } from "@nestjs/testing";
import helmet from "helmet";
import request from "supertest";
import {
  afterAll,
  afterEach,
  beforeAll,
  describe,
  expect,
  it,
  vi,
} from "vitest";

import { ReportingController } from "../src/api/reporting/reporting.controller";
import { getHelmetConfig } from "../src/utils/helmet_config";
import { integrityPolicyMiddleware } from "../src/utils/middlewares/integrity_policy";
import { registerReportingEndpoints } from "../src/utils/middlewares/reporting_endpoints";

const pageUrl = "https://music.example.test/library?private=do-not-log";
const cspReport = {
  age: 12,
  type: "csp-violation",
  url: pageUrl,
  body: {
    blockedURL: "inline",
    columnNumber: null,
    disposition: "enforce",
    documentURL: pageUrl,
    effectiveDirective: "script-src-elem",
    lineNumber: null,
    originalPolicy: "default-src 'none'; report-to default",
    referrer: null,
    sample: "private source snippet",
    sourceFile: null,
    statusCode: HttpStatus.OK,
  },
} as const;

describe("Browser reporting (e2e)", () => {
  let app: NestExpressApplication;
  let server: Server;

  beforeAll(async () => {
    const module = await Test.createTestingModule({
      controllers: [ReportingController],
    }).compile();

    app = module.createNestApplication<NestExpressApplication>({
      logger: false,
    });
    app.use(helmet(getHelmetConfig(false, "http://localhost:5173")));
    registerReportingEndpoints(app);
    app.use(integrityPolicyMiddleware);
    await app.init();
    server = app.getHttpServer();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  afterAll(async () => {
    await app.close();
  });

  it("advertises the receiver without changing the enforced policies", async () => {
    const response = await request(server)
      .get("/api/reports")
      .expect(HttpStatus.NOT_FOUND);

    expect(response.headers["reporting-endpoints"]).toBe(
      'default="/api/reports"',
    );
    const csp = response.get("content-security-policy")?.split(";");
    expect(csp).toContain("report-to default");
    expect(csp).toContain("default-src 'none'");
    expect(response.headers["cross-origin-embedder-policy"]).toBe(
      'require-corp; report-to="default"',
    );
    expect(response.headers["cross-origin-opener-policy"]).toBe(
      'same-origin; report-to="default"',
    );
    expect(response.headers["integrity-policy"]).toBe(
      "blocked-destinations=(script), endpoints=(default)",
    );
  });

  it("accepts a browser batch without logging its URLs or samples", async () => {
    const warning = vi
      .spyOn(Logger.prototype, "warn")
      .mockImplementation(() => {});
    const integrityReport = {
      age: 1,
      type: "integrity-violation",
      url: pageUrl,
      body: {
        blockedURL: "https://music.example.test/script.js",
        destination: "script",
        documentURL: pageUrl,
        reportOnly: false,
      },
    };
    const newReportType = { age: 0, type: "crash", url: pageUrl, body: null };

    const response = await request(server)
      .post("/api/reports")
      .set("Content-Type", "application/reports+json; charset=UTF-8")
      .send(JSON.stringify([cspReport, integrityReport, newReportType]))
      .expect(HttpStatus.NO_CONTENT);

    expect(response.text).toBe("");
    expect(warning.mock.calls).toEqual([
      [
        {
          type: "csp-violation",
          directive: "script-src-elem",
          disposition: "enforce",
        },
      ],
      [{ type: "integrity-violation" }],
      [{ type: "crash" }],
    ]);
  });

  it("continues accepting JSON requests", async () => {
    await request(server)
      .post("/api/reports")
      .send([cspReport])
      .expect(HttpStatus.NO_CONTENT);
  });

  it.each([
    ["malformed JSON", "["],
    ["a report sent outside a batch", JSON.stringify(cspReport)],
    [
      "a malformed body for a known report type",
      JSON.stringify([{ ...cspReport, body: {} }]),
    ],
  ])("rejects %s", async (_label, payload) => {
    await request(server)
      .post("/api/reports")
      .set("Content-Type", "application/reports+json")
      .send(payload)
      .expect(HttpStatus.BAD_REQUEST);
  });

  it("bounds the size of browser reports", async () => {
    const oversizedReport = {
      ...cspReport,
      body: { ...cspReport.body, sample: "x".repeat(100 * 1024) },
    };

    await request(server)
      .post("/api/reports")
      .set("Content-Type", "application/reports+json")
      .send(JSON.stringify([oversizedReport]))
      .expect(HttpStatus.PAYLOAD_TOO_LARGE);
  });
});
