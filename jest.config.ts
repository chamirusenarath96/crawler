import type { Config } from "jest";

const config: Config = {
  preset: "ts-jest",
  testEnvironment: "node",
  transform: {
    "^.+\\.ts$": ["ts-jest", { tsconfig: "tsconfig.test.json" }],
  },
  roots: ["<rootDir>/tests"],
  testMatch: ["**/*.test.ts"],
  moduleNameMapper: {
    "^@core/(.*)$": "<rootDir>/src/core/$1",
    "^@database/(.*)$": "<rootDir>/src/database/$1",
    "^@vendors/(.*)$": "<rootDir>/src/vendors/$1",
    "^@crawlers/(.*)$": "<rootDir>/src/crawlers/$1",
    "^@config/(.*)$": "<rootDir>/src/config/$1",
    "^@logger/(.*)$": "<rootDir>/src/logger/$1",
  },
  collectCoverageFrom: [
    "src/**/*.ts",
    "!src/index.ts",
    "!src/**/*.d.ts",
  ],
  coverageDirectory: "coverage",
  coverageReporters: ["text", "lcov", "clover"],
  verbose: true,
};

export default config;
