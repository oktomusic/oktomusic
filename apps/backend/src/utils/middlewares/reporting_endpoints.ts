import type { NestExpressApplication } from "@nestjs/platform-express";
import { json, type NextFunction, type Request, type Response } from "express";

/**
 * Reporting API endpoint name
 *
 * Used as the reference name in `report-to` CSP directive
 * and `Reporting-Endpoints` header
 */
export const REPORTING_ENDPOINT_NAME = "default";

/**
 * Reporting API endpoint path
 */
export const REPORTING_ENDPOINT_PATH = "/api/reports";

export const REPORTING_CONTENT_TYPE = "application/reports+json";

/**
 * Middleware to set the `Reporting-Endpoints` header
 *
 * @see https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Reporting-Endpoints
 */
function reportingEndpointsMiddleware(
  _req: Request,
  res: Response,
  next: NextFunction,
) {
  res.setHeader(
    "Reporting-Endpoints",
    `${REPORTING_ENDPOINT_NAME}="${REPORTING_ENDPOINT_PATH}"`,
  );

  // Helmet sets the policies but does not support the report-to parameter.
  for (const header of [
    "Cross-Origin-Embedder-Policy",
    "Cross-Origin-Opener-Policy",
  ]) {
    const policy = res.getHeader(header);
    if (typeof policy === "string" && policy !== "unsafe-none") {
      res.setHeader(
        header,
        `${policy}; report-to="${REPORTING_ENDPOINT_NAME}"`,
      );
    }
  }

  next();
}

export function registerReportingEndpoints(app: NestExpressApplication) {
  app.use(reportingEndpointsMiddleware);
  const parseReportJson = json({
    type: REPORTING_CONTENT_TYPE,
    limit: "100kb",
  });
  // Keep Nest's default JSON parser: it skips registration if it finds an
  // existing middleware named jsonParser, even when it is scoped to one path.
  app.use(
    REPORTING_ENDPOINT_PATH,
    (req: Request, res: Response, next: NextFunction) => {
      parseReportJson(req, res, next);
    },
  );
}
