import esbuild from "esbuild";
import process from "node:process";

const prod = process.argv[2] === "production";

await esbuild.build({
  entryPoints: ["src/main.ts"],
  bundle: true,
  external: ["obsidian", "electron", "@codemirror/*", "@lezer/*"],
  format: "cjs",
  target: "es2018",
  platform: "browser",
  sourcemap: !prod,
  treeShaking: true,
  outfile: "main.js",
  logLevel: "info",
});
