import {
  Body,
  Controller,
  HttpCode,
  HttpStatus,
  Logger,
  Post,
} from "@nestjs/common";
import {
  ApiBody,
  ApiConsumes,
  ApiOperation,
  ApiResponse,
  ApiTags,
  SchemaObject,
} from "@nestjs/swagger";

import {
  type ReportingBody,
  ReportingBodyJSONSchema,
  ReportingBodySchema,
} from "@oktomusic/api-schemas";

import {
  REPORTING_CONTENT_TYPE,
  REPORTING_ENDPOINT_PATH,
} from "../../utils/middlewares/reporting_endpoints";
import { ZodValidationPipe } from "../zod.pipe";

/**
 * Handle reports sent by the client using the Reporting API
 *
 * @see https://www.w3.org/TR/reporting-1
 * @see https://developer.chrome.com/docs/capabilities/web-apis/reporting-api
 * @see https://developer.mozilla.org/en-US/docs/Web/API/Reporting_API
 */
@ApiTags("Reporting")
@Controller(REPORTING_ENDPOINT_PATH)
export class ReportingController {
  private readonly logger = new Logger(ReportingController.name);

  @Post()
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiConsumes(REPORTING_CONTENT_TYPE)
  @ApiOperation({
    summary: "Receive browser reports",
    description:
      "Receives browser reports, including CSP, integrity and cross-origin policy violations",
  })
  @ApiBody({ schema: ReportingBodyJSONSchema as SchemaObject })
  @ApiResponse({
    status: HttpStatus.NO_CONTENT,
    description: "Reports received successfully",
  })
  @ApiResponse({
    status: HttpStatus.BAD_REQUEST,
    description: "Invalid report body",
  })
  @ApiResponse({
    status: HttpStatus.PAYLOAD_TOO_LARGE,
    description: "Report request exceeds 100 KiB",
  })
  receiveReport(
    @Body(new ZodValidationPipe(ReportingBodySchema)) reports: ReportingBody,
  ) {
    for (const report of reports) {
      // Report URLs, referrers and source samples can contain private data.
      if (report.type === "csp-violation" && report.body) {
        this.logger.warn({
          type: report.type,
          directive: report.body.effectiveDirective,
          disposition: report.body.disposition,
        });
      } else {
        this.logger.warn({ type: report.type });
      }
    }
  }
}
