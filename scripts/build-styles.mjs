import { Buffer } from "node:buffer";
import { readFile, writeFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";
import { transform } from "esbuild";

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
  "smart-editor.css",
  "toast.css",
  "excalidraw.css",
  "editor-skin.css",
  "wardley.css",
  "kanban.css",
  "timeline.css",
  "gantt.css",
  "workbench.css",
  "treeview.css",
  "outline-workbench.css",
];

export const stylesOutput = new URL("../styles.css", import.meta.url);

export async function buildStyles() {
  const parts = await Promise.all(
    styleFiles.map((file) => readFile(new URL(`../src/styles/${file}`, import.meta.url))),
  );
  const { code } = await transform(Buffer.concat(parts), {
    loader: "css",
    minify: true,
    sourcefile: "styles.css",
    logLevel: "warning",
  });
  return Buffer.from(code);
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  await writeFile(stylesOutput, await buildStyles());
}
