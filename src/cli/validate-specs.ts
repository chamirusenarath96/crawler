import { Logger } from "../logger/logger";
import { SpecLoader } from "../core/spec/spec-loader";

const logger = new Logger({ level: "info", pretty: true, name: "spec-validator" });
const loader = new SpecLoader(logger);

const specsDir = process.argv[2] ?? "specs";

try {
  const specs = loader.loadFromDirectory(specsDir);
  logger.info(`\nValidated ${specs.length} spec(s) successfully:\n`);
  for (const spec of specs) {
    const status = spec.enabled ? "enabled" : "disabled";
    logger.info(`  ✓ ${spec.id} (${spec.name}) [${status}] - ${spec.targets.length} target(s)`);
  }
  process.exit(0);
} catch (error) {
  const message = error instanceof Error ? error.message : String(error);
  logger.error(`Validation failed: ${message}`);
  process.exit(1);
}
