import { IDatabaseAdapter } from "../core/interfaces/database.interface";
import { ILogger } from "../core/interfaces/logger.interface";
import { DatabaseConfig } from "../config/config";
import { MongoDBAdapter } from "./mongodb/mongodb.adapter";

export class DatabaseFactory {
  static create(config: DatabaseConfig, logger: ILogger): IDatabaseAdapter {
    switch (config.type) {
      case "mongodb":
        return new MongoDBAdapter(config.uri, config.name, logger);
      default:
        throw new Error(
          `Unsupported database type: "${config.type}". Implement IDatabaseAdapter and register it.`
        );
    }
  }
}
