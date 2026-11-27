import { randomUUID } from "node:crypto";
import { readdir, rm } from "node:fs/promises";
import type { TestProject } from "vitest/node";

declare module "vitest" {
  interface ProvidedContext {
    databaseRun: string;
  }
}

export default function setup(project: TestProject) {
  const run = randomUUID();
  project.provide("databaseRun", run);
  return async () => {
    // libSQL can hold Windows file handles until the test worker exits.
    const files = await readdir(".data").catch((error: NodeJS.ErrnoException) => {
      if (error.code === "ENOENT") return [];
      throw error;
    });
    await Promise.all(files.filter((file) => file.startsWith(`test-${run}-`))
      .map((file) => rm(`.data/${file}`, { force: true, recursive: true, maxRetries: 20, retryDelay: 100 })));
  };
}
