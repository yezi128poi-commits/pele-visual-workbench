import esbuild from "esbuild";
import { readFile, writeFile } from "node:fs/promises";
import process from "node:process";

const prod = process.argv[2] === "production";

// Keep the original cascade order, including the late layout and skin overrides.
const styleFiles = [
  "editor-shell.css",
  "flowchart.css",
  "chart-appearance.css",
  "code-drawer.css",
  "floating-ui.css",
  "note-entry.css",
  "templates-help.css",
  "data-forms.css",
  "builder.css",
  "journey-canvas.css",
  "quadrant.css",
  "journey-form.css",
  "form-layout.css",
  "flowchart-layout.css",
  "mindmap.css",
  "source.css",
  "toast.css",
  "excalidraw.css",
  "editor-skin.css",
  "wardley.css",
  "kanban.css",
  "timeline.css",
  "gantt.css",
];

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

const styles = await Promise.all(
  styleFiles.map((file) => readFile(new URL(`src/styles/${file}`, import.meta.url))),
);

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

await writeFile(new URL("styles.css", import.meta.url), Buffer.concat(styles));
