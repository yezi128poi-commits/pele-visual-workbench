import esbuild from "esbuild";
import { readFile } from "node:fs/promises";
import process from "node:process";

const prod = process.argv[2] === "production";

if (prod) {
  const [pkg, manifest] = await Promise.all(
    ["package.json", "manifest.json"].map(async (file) =>
      JSON.parse(await readFile(new URL(file, import.meta.url), "utf8")),
    ),
  );
  if (typeof pkg.version !== "string" || !pkg.version || pkg.version !== manifest.version) {
    throw new Error(
      "Version mismatch: package.json (" + pkg.version + ") and manifest.json (" + manifest.version + ") must match.",
    );
  }
}

await esbuild.build({
  entryPoints: ["src/main.ts"],
  bundle: true,
  external: ["obsidian", "electron", "@codemirror/*", "@lezer/*"],
  format: "cjs",
  target: "es2018",
  platform: "browser",
  sourcemap: !prod,
  treeShaking: true,
  ...(prod && { minify: true, legalComments: "none" }),
  outfile: "main.js",
  logLevel: "info",
});
