import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
  test: { pool: "forks", globalSetup: "tests/helpers/database-setup.ts", include: ["tests/unit/**/*.test.ts"] },
});
