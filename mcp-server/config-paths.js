import process from "node:process";
import { existsSync } from "node:fs";
import appConfigPolicy from "./app-config-policy/index.js";
import os from "node:os";
import nodePath from "node:path";

const APP_CONFIG_DIR = process.env.INK_APP_CONFIG_NAMESPACE === appConfigPolicy.development_namespace
	? appConfigPolicy.development_namespace
	: appConfigPolicy.current_namespace;
const APP_CONFIG_FILES = Object.freeze(appConfigPolicy.files);

function absolutePath(path) {
	return typeof path === "string" && nodePath.isAbsolute(path) ? path : null;
}

function defaultXdgConfigHome(platformName, homeDir) {
	if (platformName === "win32") return null;
	return absolutePath(homeDir) ? nodePath.join(homeDir, ".config") : null;
}

function platformConfigDir(env, platformName, homeDir) {
	if (platformName === "darwin")
		return nodePath.join(homeDir, "Library", "Application Support");
	if (platformName === "win32") {
		return (
			absolutePath(env.APPDATA) || nodePath.join(homeDir, "AppData", "Roaming")
		);
	}
	return (
		absolutePath(env.XDG_CONFIG_HOME) ||
		defaultXdgConfigHome(platformName, homeDir)
	);
}

export function appConfigBaseDirs({
	env = process.env,
	homeDir = os.homedir(),
	platformName = os.platform(),
	platformDir = platformConfigDir(env, platformName, homeDir),
} = {}) {
	const primary =
		absolutePath(env.XDG_CONFIG_HOME) ||
		defaultXdgConfigHome(platformName, homeDir) ||
		platformDir;
	const dirs = primary ? [primary] : [];
	if (platformDir && platformDir !== primary) dirs.push(platformDir);
	return dirs;
}

function namespaceDir(namespace) {
	if (namespace === "current") return APP_CONFIG_DIR;
	throw new Error(`Unknown app config namespace: ${namespace}`);
}

function preferredAppConfigPath(configDir, fileName) {
	return nodePath.join(configDir, APP_CONFIG_DIR, fileName);
}

export function preferredDocumentLocationsPath({
	configDir,
	configDirs = configDir ? [configDir] : appConfigBaseDirs(),
} = {}) {
	return preferredAppConfigPath(configDirs[0], APP_CONFIG_FILES.document_locations);
}

function existingOrPreferredAppConfigPath(configDirs, fileName) {
	for (const configDir of configDirs) {
		for (const namespace of appConfigPolicy.namespace_read_order) {
			const candidate = nodePath.join(
				configDir,
				namespaceDir(namespace),
				fileName,
			);
			if (existsSync(candidate)) return candidate;
		}
	}

	return preferredAppConfigPath(configDirs[0], fileName);
}

export function appConfigFilePath(
	fileName,
	{
		configDir,
		configDirs = configDir ? [configDir] : appConfigBaseDirs(),
	} = {},
) {
	return existingOrPreferredAppConfigPath(configDirs, fileName);
}

export function documentLocationsPath({
	configDir,
	configDirs = configDir ? [configDir] : appConfigBaseDirs(),
} = {}) {
	return existingOrPreferredAppConfigPath(configDirs, APP_CONFIG_FILES.document_locations);
}
