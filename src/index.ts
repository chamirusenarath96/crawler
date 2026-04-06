import { loadConfig } from "./config/config";
import { Logger } from "./logger/logger";
import { SpecLoader } from "./core/spec/spec-loader";
import { CrawlerEngine, EngineOptions } from "./core/engine/crawler-engine";
import { CrawlerFactory } from "./crawlers/crawler.factory";
import { DatabaseFactory } from "./database/database.factory";
import { VendorFactory } from "./vendors/vendor.factory";

async function main(): Promise<void> {
  const config = loadConfig();
  const logger = new Logger({
    level: config.logging.level,
    pretty: config.logging.pretty,
    name: "crawler",
  });

  logger.info("=== Crawler Framework Starting ===");
  logger.info(`Database: ${config.database.type} | Vendor: ${config.vendor.type}`);

  const database = DatabaseFactory.create(config.database, logger);
  const vendor = VendorFactory.create(config.vendor, logger);
  const crawlerFactory = new CrawlerFactory(logger, config.crawler.userAgent);

  await vendor.initialize({ name: config.vendor.type });
  const runContext = vendor.getRunContext();
  logger.info(`Run ID: ${runContext.runId} | Triggered by: ${runContext.triggeredBy}`);

  await database.connect();

  const specLoader = new SpecLoader(logger);

  let specFilter = process.argv.find((arg) => arg.startsWith("--spec="));
  const specsDir = process.argv.find((arg) => arg.startsWith("--specs-dir="));

  const resolvedSpecsDir = specsDir
    ? specsDir.split("=")[1]
    : config.crawler.specsDir;

  const engineOptions: EngineOptions = {
    maxConcurrency: config.crawler.maxConcurrency,
    defaultTimeout: config.crawler.defaultTimeout,
    defaultRetries: config.crawler.defaultRetries,
  };

  const engine = new CrawlerEngine(crawlerFactory, database, logger, engineOptions);

  engine.on("onStart", (specId) => {
    logger.info(`▶ Spec started: ${specId}`);
  });

  engine.on("onProgress", (specId, completed, total) => {
    logger.info(`⏳ Progress [${specId}]: ${completed}/${total}`);
  });

  engine.on("onResult", (specId, result) => {
    const status = result.success ? "✓" : "✗";
    logger.info(`${status} [${specId}] ${result.url} (${result.durationMs}ms)`);
  });

  engine.on("onError", (specId, error) => {
    logger.error(`Error in spec ${specId}: ${error.message}`);
  });

  engine.on("onComplete", (specId, records) => {
    logger.info(`✔ Spec completed: ${specId} (${records.length} records)`);
  });

  try {
    let specs;
    if (specFilter) {
      const specPath = specFilter.split("=")[1];
      specs = [specLoader.loadFromFile(specPath)];
    } else {
      specs = specLoader.loadEnabled(resolvedSpecsDir);
    }

    if (specs.length === 0) {
      logger.warn("No enabled specs found. Nothing to crawl.");
      await cleanup(database, vendor, logger);
      return;
    }

    logger.info(`Loaded ${specs.length} spec(s) to execute`);

    const results = await engine.runSpecs(specs);

    let totalRecords = 0;
    const summary: string[] = [];
    for (const [specId, records] of results) {
      totalRecords += records.length;
      summary.push(`- **${specId}**: ${records.length} records`);
    }

    const summaryText = `Crawled ${specs.length} spec(s), saved ${totalRecords} records.\n${summary.join("\n")}`;
    logger.info(`\n=== Summary ===\n${summaryText}`);

    await vendor.reportStatus("success", summaryText);
    vendor.setOutput("total_records", String(totalRecords));
    vendor.setOutput("specs_count", String(specs.length));
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    logger.fatal(`Crawler failed: ${message}`);
    await vendor.reportStatus("failure", `Error: ${message}`);
    process.exitCode = 1;
  } finally {
    await cleanup(database, vendor, logger);
  }
}

async function cleanup(
  database: { disconnect(): Promise<void> },
  _vendor: unknown,
  logger: { info(msg: string): void }
): Promise<void> {
  await database.disconnect();
  logger.info("=== Crawler Framework Finished ===");
}

main();
