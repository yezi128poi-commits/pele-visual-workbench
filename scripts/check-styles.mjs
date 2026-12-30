import { readFile } from "node:fs/promises";
import process from "node:process";
import { buildStyles, stylesOutput } from "./build-styles.mjs";

const [expected, actual] = await Promise.all([
  buildStyles(),
  readFile(stylesOutput).catch((error) => {
    if (error.code === "ENOENT") return null;
    throw error;
  }),
]);

if (!actual || !expected.equals(actual)) {
  console.error("styles.css is missing or out of sync. Run npm run build and commit the regenerated styles.css.");
  process.exitCode = 1;
} else {
  console.info("styles.css matches the production stylesheet byte for byte.");
}
