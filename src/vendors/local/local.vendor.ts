import {
  IVendorAdapter,
  VendorConfig,
  VendorRunContext,
} from "../../core/interfaces/vendor.interface";
import { ILogger } from "../../core/interfaces/logger.interface";

export class LocalVendor implements IVendorAdapter {
  readonly name = "local";
  private config: VendorConfig | null = null;
  private outputs: Map<string, string> = new Map();

  constructor(private logger: ILogger) {}

  async initialize(config: VendorConfig): Promise<void> {
    this.config = config;
    this.logger.info("Local vendor initialized");
  }

  getRunContext(): VendorRunContext {
    return {
      runId: `local-${Date.now()}`,
      triggeredBy: "manual",
      startedAt: new Date(),
      environment: {
        cwd: process.cwd(),
        nodeVersion: process.version,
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
    this.logger.info(`Run completed with status: ${status}`, {
      step: summary,
    });
  }

  setOutput(key: string, value: string): void {
    this.outputs.set(key, value);
    this.logger.debug(`Output set: ${key}=${value}`);
  }
}
