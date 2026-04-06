import { IVendorAdapter } from "../core/interfaces/vendor.interface";
import { ILogger } from "../core/interfaces/logger.interface";
import { VendorConfigOptions } from "../config/config";
import { GitHubActionsVendor } from "./github-actions/github-actions.vendor";
import { LocalVendor } from "./local/local.vendor";

export class VendorFactory {
  static create(config: VendorConfigOptions, logger: ILogger): IVendorAdapter {
    switch (config.type) {
      case "github-actions":
        return new GitHubActionsVendor(logger);
      case "local":
        return new LocalVendor(logger);
      default:
        throw new Error(
          `Unsupported vendor type: "${config.type}". Implement IVendorAdapter and register it.`
        );
    }
  }
}
