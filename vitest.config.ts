import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
	resolve: {
		alias: {
			// npm 的 obsidian 包只有类型声明；运行时测试用最小 shim。
			obsidian: fileURLToPath(new URL("./tests/stubs/obsidian.ts", import.meta.url)),
		},
	},
	test: {
		// 只跑当前测试；_backup/<旧版本>/tests 是回滚快照，不能被当成现行基线。
		include: ["tests/**/*.test.ts"],
	},
});
