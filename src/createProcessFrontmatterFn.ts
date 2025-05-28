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

	const enteringBaseName = `${propertyName}.base`;

	// Find the key that ends with "propertyName.base"
	const basePath = Object.keys(vaultFlow).find((key) =>
		key.endsWith(enteringBaseName)
	);

	if (!basePath) return;

	const baseFile = plugin.app.vault.getFileByPath(basePath);

	if (!baseFile) return;

	const link = `[[${enteringBaseName}]]`;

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

			// Delete the "entered" property for all removed links
			for (const path of pathsToRemove) {
				delete frontmatter[
					`entered-${path.split("/").pop()?.split(".")[0]}`
				];
			}
		} else {
			frontmatter.baseflow = [link];
		}
	} else {
		frontmatter.baseflow = [link];
	}

	// Add the entered property
	frontmatter[`entered-${enteringBaseName.split(".")[0]}`] =
		new Date().toISOString();

	// Now remove all properties matching the activePropertiesToListenFor
	for (const property of plugin.activePropertiesToListenFor) {
		delete frontmatter[property];
	}
}
