import * as fs from "fs";
import {
  IVendorAdapter,
  VendorConfig,
  VendorRunContext,
} from "../../core/interfaces/vendor.interface";
import { ILogger } from "../../core/interfaces/logger.interface";

export class GitHubActionsVendor implements IVendorAdapter {
  readonly name = "github-actions";
  private config: VendorConfig | null = null;

  constructor(private logger: ILogger) {}

  async initialize(config: VendorConfig): Promise<void> {
    this.config = config;
    this.logger.info("GitHub Actions vendor initialized");
  }

  getRunContext(): VendorRunContext {
    const eventName = process.env.GITHUB_EVENT_NAME ?? "unknown";
    let triggeredBy: VendorRunContext["triggeredBy"];

    if (eventName === "schedule") {
      triggeredBy = "schedule";
    } else if (eventName === "repository_dispatch") {
      triggeredBy = "webhook";
    } else {
      triggeredBy = "manual";
    }

    return {
      runId: process.env.GITHUB_RUN_ID ?? `local-${Date.now()}`,
      triggeredBy,
      startedAt: new Date(),
      environment: {
        repository: process.env.GITHUB_REPOSITORY ?? "",
        ref: process.env.GITHUB_REF ?? "",
        sha: process.env.GITHUB_SHA ?? "",
        actor: process.env.GITHUB_ACTOR ?? "",
        workflow: process.env.GITHUB_WORKFLOW ?? "",
        runNumber: process.env.GITHUB_RUN_NUMBER ?? "",
      },
    };
  }

  getSecret(key: string): string | undefined {
    return process.env[key];
  }

  getEnvironmentVariable(key: string): string | undefined {
    return process.env[key];
  }

  async reportStatus(
    status: "success" | "failure",
    summary: string
  ): Promise<void> {
    const summaryFile = process.env.GITHUB_STEP_SUMMARY;
    if (summaryFile) {
      const icon = status === "success" ? "✅" : "❌";
      const content = `## ${icon} Crawler Run ${status === "success" ? "Succeeded" : "Failed"}\n\n${summary}\n`;
      fs.appendFileSync(summaryFile, content);
      this.logger.info("Wrote GitHub Actions step summary");
    }

    this.logger.info(`Run status: ${status}`, { step: summary });
  }

  setOutput(key: string, value: string): void {
    const outputFile = process.env.GITHUB_OUTPUT;
    if (outputFile) {
      fs.appendFileSync(outputFile, `${key}=${value}\n`);
    }
  }
}
