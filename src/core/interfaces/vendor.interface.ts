export interface VendorConfig {
  name: string;
  schedule?: string;
  environment?: Record<string, string>;
  secrets?: string[];
  timeout?: number;
  retries?: number;
}

export interface VendorRunContext {
  runId: string;
  triggeredBy: "schedule" | "manual" | "webhook";
  startedAt: Date;
  environment: Record<string, string>;
}

export interface IVendorAdapter {
  readonly name: string;

  initialize(config: VendorConfig): Promise<void>;
  getRunContext(): VendorRunContext;
  getSecret(key: string): string | undefined;
  getEnvironmentVariable(key: string): string | undefined;
  reportStatus(status: "success" | "failure", summary: string): Promise<void>;
  setOutput(key: string, value: string): void;
}
