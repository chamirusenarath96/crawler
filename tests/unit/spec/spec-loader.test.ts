import * as path from "path";
import * as fs from "fs";
import * as os from "os";
import { SpecLoader } from "../../../src/core/spec/spec-loader";
import { MockLogger } from "../../helpers/mock-logger";

describe("SpecLoader", () => {
  let loader: SpecLoader;
  let logger: MockLogger;
  let tmpDir: string;

  beforeEach(() => {
    logger = new MockLogger();
    loader = new SpecLoader(logger);
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "crawler-test-"));
  });

  afterEach(() => {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  describe("loadFromFile", () => {
    it("should load a valid YAML spec", () => {
      const specContent = `
id: test-crawler
name: Test Crawler
description: A test crawler
version: "1.0.0"
enabled: true
targets:
  - url: https://example.com
    type: css
    selectors:
      title:
        selector: h1
output:
  collection: test
  mode: insert
`;
      const filePath = path.join(tmpDir, "test.spec.yml");
      fs.writeFileSync(filePath, specContent);

      const spec = loader.loadFromFile(filePath);

      expect(spec.id).toBe("test-crawler");
      expect(spec.name).toBe("Test Crawler");
      expect(spec.targets).toHaveLength(1);
      expect(spec.targets[0].type).toBe("css");
      expect(spec.output.collection).toBe("test");
    });

    it("should load a valid JSON spec", () => {
      const spec = {
        id: "json-test",
        name: "JSON Test",
        description: "JSON spec",
        version: "1.0.0",
        enabled: true,
        targets: [
          {
            url: "https://api.example.com/data",
            type: "api",
            method: "GET",
          },
        ],
        output: { collection: "json-test", mode: "insert" },
      };
      const filePath = path.join(tmpDir, "test.spec.json");
      fs.writeFileSync(filePath, JSON.stringify(spec));

      const loaded = loader.loadFromFile(filePath);

      expect(loaded.id).toBe("json-test");
      expect(loaded.targets[0].type).toBe("api");
    });

    it("should throw for missing file", () => {
      expect(() => loader.loadFromFile("/nonexistent/file.yml")).toThrow(
        "Spec file not found"
      );
    });

    it("should throw for unsupported format", () => {
      const filePath = path.join(tmpDir, "test.txt");
      fs.writeFileSync(filePath, "not a spec");

      expect(() => loader.loadFromFile(filePath)).toThrow(
        "Unsupported spec file format"
      );
    });

    it("should throw for invalid spec (missing required fields)", () => {
      const specContent = `
id: incomplete
name: Incomplete
`;
      const filePath = path.join(tmpDir, "invalid.spec.yml");
      fs.writeFileSync(filePath, specContent);

      expect(() => loader.loadFromFile(filePath)).toThrow("Invalid spec");
    });
  });

  describe("loadFromDirectory", () => {
    it("should load all spec files in directory", () => {
      const makeSpec = (id: string) => `
id: ${id}
name: ${id}
description: test
version: "1.0.0"
enabled: true
targets:
  - url: https://example.com
    type: css
    selectors:
      title:
        selector: h1
output:
  collection: ${id}
  mode: insert
`;
      fs.writeFileSync(path.join(tmpDir, "a.spec.yml"), makeSpec("a"));
      fs.writeFileSync(path.join(tmpDir, "b.spec.yml"), makeSpec("b"));

      const specs = loader.loadFromDirectory(tmpDir);

      expect(specs).toHaveLength(2);
    });

    it("should skip files with underscore prefix", () => {
      const spec = `
id: active
name: Active
description: test
version: "1.0.0"
enabled: true
targets:
  - url: https://example.com
    type: css
    selectors:
      title:
        selector: h1
output:
  collection: active
  mode: insert
`;
      fs.writeFileSync(path.join(tmpDir, "active.spec.yml"), spec);
      fs.writeFileSync(path.join(tmpDir, "_template.spec.yml"), spec);

      const specs = loader.loadFromDirectory(tmpDir);

      expect(specs).toHaveLength(1);
      expect(specs[0].id).toBe("active");
    });

    it("should throw for nonexistent directory", () => {
      expect(() => loader.loadFromDirectory("/nonexistent/dir")).toThrow(
        "Specs directory not found"
      );
    });
  });

  describe("loadEnabled", () => {
    it("should only return enabled specs", () => {
      const makeSpec = (id: string, enabled: boolean) => `
id: ${id}
name: ${id}
description: test
version: "1.0.0"
enabled: ${enabled}
targets:
  - url: https://example.com
    type: css
    selectors:
      title:
        selector: h1
output:
  collection: ${id}
  mode: insert
`;
      fs.writeFileSync(
        path.join(tmpDir, "enabled.spec.yml"),
        makeSpec("enabled", true)
      );
      fs.writeFileSync(
        path.join(tmpDir, "disabled.spec.yml"),
        makeSpec("disabled", false)
      );

      const specs = loader.loadEnabled(tmpDir);

      expect(specs).toHaveLength(1);
      expect(specs[0].id).toBe("enabled");
    });
  });
});
