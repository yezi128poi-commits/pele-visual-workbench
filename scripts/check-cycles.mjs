import { relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";

const root = fileURLToPath(new URL("../", import.meta.url));
const config = ts.getParsedCommandLineOfConfigFile(resolve(root, "tsconfig.json"), {}, {
	...ts.sys,
	onUnRecoverableConfigFileDiagnostic(diagnostic) {
		throw new Error(ts.flattenDiagnosticMessageText(diagnostic.messageText, "\n"));
	},
});
if (config.errors.length) {
	throw new Error(config.errors.map(({ messageText }) => ts.flattenDiagnosticMessageText(messageText, "\n")).join("\n"));
}

const files = ts.sys.readDirectory(
	root,
	[".ts", ".tsx", ".mts", ".cts", ".js", ".jsx", ".mjs", ".cjs"],
	["node_modules", ".git", "_backup", "_probe*", "coverage", "main.js"],
);
const moduleName = (file) => relative(root, file).split(sep).join("/");
const graph = new Map(files.map((file) => [moduleName(file), new Set()]));
const resolutionCache = ts.createModuleResolutionCache(
	root,
	(file) => (ts.sys.useCaseSensitiveFileNames ? file : file.toLowerCase()),
	config.options,
);

for (const file of files) {
	const dependencies = graph.get(moduleName(file));
	// Include type imports and re-exports, as well as literal import() and require() references.
	const { importedFiles } = ts.preProcessFile(ts.sys.readFile(file), true, true);
	for (const { fileName } of importedFiles) {
		const { resolvedModule } = ts.resolveModuleName(fileName, file, config.options, ts.sys, resolutionCache);
		if (!resolvedModule) continue;
		const dependency = moduleName(resolvedModule.resolvedFileName);
		if (graph.has(dependency)) dependencies.add(dependency);
	}
}

const visited = new Set();
const path = [];
const cycles = [];

function visit(file) {
	const start = path.indexOf(file);
	if (start !== -1) {
		cycles.push([...path.slice(start), file]);
		return;
	}
	if (visited.has(file)) return;
	path.push(file);
	for (const dependency of graph.get(file)) visit(dependency);
	path.pop();
	visited.add(file);
}

for (const file of graph.keys()) visit(file);

if (cycles.length) {
	for (const cycle of cycles) process.stderr.write(cycle.join(" -> ") + "\n");
	process.exitCode = 1;
}
process.stdout.write(`Module dependency cycles: ${cycles.length} (${graph.size} files, including type imports)\n`);
