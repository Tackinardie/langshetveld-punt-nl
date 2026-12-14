import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    // Elk databasetestbestand maakt een eigen database; na elkaar houdt de testserver rustig.
    fileParallelism: false,
  },
});
