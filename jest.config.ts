import type { JestConfigWithTsJest } from "ts-jest";

const config: JestConfigWithTsJest = {
  displayName: "template",
  preset: "ts-jest/presets/js-with-ts-esm",
  testEnvironment: "node",
  reporters: ["default", "<rootDir>/jest-failure-reporter.ts"],
  // Splits CI's --shard runs by recorded duration; no effect without --shard.
  testSequencer: "<rootDir>/scripts/ci/jest-shard-sequencer.mjs",
  maxWorkers: 1,
  // Recycles the worker between files once it holds this much, so one long
  // run (a CI shard) doesn't build up enough heap to OOM. `npm test` passes
  // --runInBand, which runs without a worker and ignores this.
  workerIdleMemoryLimit: "512MB",
  extensionsToTreatAsEsm: [".ts"],
  moduleNameMapper: {
    "^(\\.{1,2}/.*)\\.js$": "$1",
    "^@/(.*)$": "<rootDir>/src/$1",
  },
  transform: {
    "^.+\\.tsx?$": [
      "ts-jest",
      {
        useESM: true,
      },
    ],
  },
  testMatch: ["**/__tests__/**/*.test.ts"],
  setupFiles: ["<rootDir>/jest.setup.ts"],
  testPathIgnorePatterns: ["/node_modules/", "/.claude/worktrees/"],
  moduleFileExtensions: ["ts", "tsx", "js", "jsx", "json", "node"],
  collectCoverageFrom: ["src/**/*.ts", "!src/**/*.d.ts"],
  coverageDirectory: "coverage",
};

export default config;
