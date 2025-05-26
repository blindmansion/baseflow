import BaseflowPlugin from "main";

export function processFrontmatterFn(
	frontmatter: Record<string, unknown>,
	plugin: BaseflowPlugin
): void {
	let hasPropertyListeningFor = false;
	let propertyName = "";

	console.log("Frontmatter", frontmatter);

	for (const property of plugin.activePropertiesToListenFor) {
		const value = frontmatter[property];

		if (value === true) {
			hasPropertyListeningFor = true;
			propertyName = property;
			break;
		}
	}

	if (!hasPropertyListeningFor) return;

	console.log(propertyName, "is true");

	const vaultFlow = plugin.vaultFlow;

	const baseName = `${propertyName}.base`;

	// Find the key that ends with "propertyName.base"
	const basePath = Object.keys(vaultFlow).find((key) =>
		key.endsWith(baseName)
	);

	if (!basePath) return;

	const baseFile = plugin.app.vault.getFileByPath(basePath);

	if (!baseFile) return;

	const baseData = vaultFlow[basePath];

	console.log(baseData, "is the base");

	console.log(basePath, "is the base path");

	const link = `[[${baseName}]]`;

	if (frontmatter.baseflow) {
		if (Array.isArray(frontmatter.baseflow)) {
			const currentLinks = frontmatter.baseflow;

			const pathsToRemove: string[] = [];

			for (const [path, data] of Object.entries(plugin.vaultFlow)) {
				// Remove all links which have the basePath as a child
				if (data.childPaths.includes(basePath)) {
					pathsToRemove.push(path);
					console.log("removing", path);
				}
			}

			const linksToRemove = pathsToRemove.map((path) => {
				return `[[${path.split("/").pop()}]]`;
			});

			// Filter out the links to remove
			const newLinks: Set<string> = new Set(
				currentLinks.filter((link) => !linksToRemove.includes(link))
			);

			newLinks.add(link);

			frontmatter.baseflow = [...newLinks];
		} else {
			frontmatter.baseflow = [link];
		}
	} else {
		frontmatter.baseflow = [link];
	}

	// Now remove all properties matching the activePropertiesToListenFor
	for (const property of plugin.activePropertiesToListenFor) {
		delete frontmatter[property];
	}
}
