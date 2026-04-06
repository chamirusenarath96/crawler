import * as fs from "fs";
import * as path from "path";
import * as yaml from "yaml";
import { CrawlerSpec, createSpecValidator } from "./spec.schema";
import { ILogger } from "../interfaces/logger.interface";

export class SpecLoader {
  private validator = createSpecValidator();

  constructor(private logger: ILogger) {}

  loadFromFile(filePath: string): CrawlerSpec {
    const absolutePath = path.resolve(filePath);
    this.logger.info("Loading spec from file", { step: absolutePath });

    if (!fs.existsSync(absolutePath)) {
      throw new Error(`Spec file not found: ${absolutePath}`);
    }

    const content = fs.readFileSync(absolutePath, "utf-8");
    const ext = path.extname(absolutePath).toLowerCase();

    let parsed: unknown;
    if (ext === ".yml" || ext === ".yaml") {
      parsed = yaml.parse(content);
    } else if (ext === ".json") {
      parsed = JSON.parse(content);
    } else {
      throw new Error(`Unsupported spec file format: ${ext}. Use .yml, .yaml, or .json`);
    }

    return this.validate(parsed, absolutePath);
  }

  loadFromDirectory(dirPath: string): CrawlerSpec[] {
    const absolutePath = path.resolve(dirPath);
    this.logger.info("Loading specs from directory", { step: absolutePath });

    if (!fs.existsSync(absolutePath)) {
      throw new Error(`Specs directory not found: ${absolutePath}`);
    }

    const files = fs.readdirSync(absolutePath).filter((f) => {
      const ext = path.extname(f).toLowerCase();
      return (
        (ext === ".yml" || ext === ".yaml" || ext === ".json") &&
        !f.startsWith("_")
      );
    });

    this.logger.info(`Found ${files.length} spec files`);

    return files.map((file) => this.loadFromFile(path.join(absolutePath, file)));
  }

  loadEnabled(dirPath: string): CrawlerSpec[] {
    return this.loadFromDirectory(dirPath).filter((spec) => spec.enabled);
  }

  private validate(data: unknown, source: string): CrawlerSpec {
    const valid = this.validator(data);

    if (!valid) {
      const errors = this.validator.errors
        ?.map((e) => `  ${e.instancePath || "/"}: ${e.message}`)
        .join("\n");
      throw new Error(
        `Invalid spec in ${source}:\n${errors}`
      );
    }

    return data as unknown as CrawlerSpec;
  }
}
