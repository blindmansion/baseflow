import { App, TFile, normalizePath } from "obsidian";
import { BaseflowJson } from "./models";

export function uniquePush<T>(array: T[], item: T) {
	if (array.includes(item)) return;
	array.push(item);
}

export function getChildNamePropertiesFromPaths(
	childPaths: string[]
): string[] {
	const childNameProperties: string[] = [];

	for (const childPath of childPaths) {
		const childName = childPath.split("/").pop()?.split(".")[0];
		if (childName) {
			uniquePush(childNameProperties, childName);
		}
	}

	return childNameProperties;
}

export function getFileFromPath(
	path: string,
	vaultFlow: BaseflowJson,
	app: App
): TFile | null {
	if (!path || typeof path !== "string") {
		return null;
	}

	const file = app.vault.getFileByPath(path);
	if (!file) {
		return null;
	}

	if (file.extension !== "base") {
		return null;
	}

	if (Object.keys(vaultFlow).includes(file.path)) {
		return file;
	} else {
		return null;
	}
}

export function pathToBasename(path: string): string | null {
	if (!path || typeof path !== "string") {
		return null;
	}

	const normalizedPath = normalizePath(path);
	const filename = normalizedPath.split("/").pop();

	if (!filename) {
		return null;
	}

	return filename.split(".")[0];
}

export function basenameToPath(
	basename: string,
	vaultFlow: BaseflowJson
): string | null {
	for (const path of Object.keys(vaultFlow)) {
		if (pathToBasename(path) === basename) {
			return path;
		}
	}

	return null;
}

export function enteredPropertyNameToPath(
	enteredPropertyName: string,
	vaultFlow: BaseflowJson
): string | null {
	if (!enteredPropertyName || typeof enteredPropertyName !== "string") {
		return null;
	}

	const parts = enteredPropertyName.split("-");
	if (parts.length < 2 || parts[0] !== "entered") {
		return null;
	}

	// Rejoin everything after "entered-" in case basename contains hyphens
	const basename = parts.slice(1).join("-");
	return basenameToPath(basename, vaultFlow);
}

export function toPropertyNameToPath(
	toPropertyName: string,
	vaultFlow: BaseflowJson
): string | null {
	if (!toPropertyName || typeof toPropertyName !== "string") {
		return null;
	}

	const parts = toPropertyName.split("-");
	if (parts.length < 2 || parts[0] !== "to") {
		return null;
	}

	// Rejoin everything after "to-" in case basename contains hyphens
	const basename = parts.slice(1).join("-");
	return basenameToPath(basename, vaultFlow);
}

export function baseLinkToPath(
	baseLink: string,
	vaultFlow: BaseflowJson
): string | null {
	if (!baseLink || typeof baseLink !== "string") {
		return null;
	}

	const parts = baseLink.split("[[");
	if (parts.length < 2) {
		return null;
	}

	const path = parts[1].split("]]")[0];
	if (!path) {
		return null;
	}

	for (const base of Object.keys(vaultFlow)) {
		if (base.endsWith(path)) {
			return base;
		}
	}

	return null;
}
