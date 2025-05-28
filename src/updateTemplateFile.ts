import BaseflowPlugin from "main";
import { getChildNamePropertiesFromPaths } from "./util";

export async function updateTemplateFile(plugin: BaseflowPlugin) {
	const templateFile = plugin.app.vault.getFileByPath(
		plugin.templateFilePath
	);

	if (!templateFile) {
		throw new Error("Template file not found");
	}

	const vaultFlow = plugin.vaultFlowJson;

	const basePaths: Set<string> = new Set();

	for (const [path, childPaths] of Object.entries(vaultFlow)) {
		basePaths.add(path);
		for (const childPath of childPaths) {
			basePaths.add(childPath);
		}
	}

	const basePropertyNames = getChildNamePropertiesFromPaths(
		Array.from(basePaths)
	);

	console.log(basePropertyNames, "is the base property names");

	await plugin.app.fileManager.processFrontMatter(
		templateFile,
		(frontmatter) => {
			for (const property of Object.keys(frontmatter)) {
				delete frontmatter[property];
			}

			for (const basePropertyName of basePropertyNames) {
				frontmatter[basePropertyName] = false;
				frontmatter[`entered-${basePropertyName}`] =
					new Date().toISOString();
			}

			console.log(frontmatter, "is the frontmatter");
		}
	);
}
