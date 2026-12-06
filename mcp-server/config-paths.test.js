import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import process from "node:process";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import { URL, fileURLToPath } from "node:url";
import { build } from "esbuild";
import * as scope from "./tool-scope.js";

test("packaged CommonJS config path module starts without an import URL", async () => {
	const rootDir = await mkdtemp(
		path.join(os.tmpdir(), "ink-mcp-packaged-config-paths-"),
	);
	const outfile = path.join(rootDir, "config-paths.cjs");

	try {
		await build({
			bundle: true,
			entryPoints: [fileURLToPath(new URL("./config-paths.js", import.meta.url))],
			format: "cjs",
			logLevel: "silent",
			outfile,
			platform: "node",
			target: "node18",
		});

		const result = spawnSync(process.execPath, [outfile], { encoding: "utf-8" });

		assert.equal(result.status, 0, result.stderr);
		assert.doesNotMatch(result.stderr, /ERR_INVALID_URL/);
	} finally {
		await rm(rootDir, { recursive: true, force: true });
	}
});

test("application history grants no tool access", async () => {
	const rootDir = await mkdtemp(
		path.join(os.tmpdir(), "ink-mcp-tilde-paths-"),
	);
	const configDir = path.join(rootDir, "config");
	const absoluteDocumentRoot = path.join(rootDir, "Absolute Vault");
	const configPath = path.join(configDir, "io.mamahuhu.ink", "document-locations.json");

	await mkdir(path.dirname(configPath), { recursive: true });
	await writeFile(
		configPath,
		JSON.stringify({
			selected_root: "~/Primary Vault",
			recent_folders: [
				{
					label: "Windows separator",
					path: "~\\Secondary Vault",
					mounted: true,
				},
				{ label: "Home", path: "~", mounted: true },
				{ label: "Absolute", path: absoluteDocumentRoot, mounted: true },
			],
		}),
		"utf-8",
	);

	try {
		assert.deepEqual(scope.toolScopeFromEnvironment({}), {
			documentRootPath: "", allowedRoots: [], writableRoots: [],
		});
	} finally {
		await rm(rootDir, { recursive: true, force: true });
	}
});
