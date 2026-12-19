import { defineConfig } from "vitest/config";

/** Checks that run inside a real Obsidian. Slower than the unit tests, so they have their own command. */
export default defineConfig({
  test: {
    include: ["tests/app/*.check.ts"],
    // Each file starts its own copy of Obsidian, so they can run side by side.
    maxWorkers: 5,
    testTimeout: 30_000,
    hookTimeout: 60_000,
  },
});
