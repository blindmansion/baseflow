import { App, TFile, getLinkpath } from "obsidian";

export function createProcessFrontmatterFn(
	app: App,
	file: TFile
): (frontmatter: any) => void {
	return (frontmatter: any) => {
		console.log("frontmatter check");
		if (!frontmatter.baseflow) return;
		if (!Array.isArray(frontmatter.baseflow)) return;

		const links = frontmatter.baseflow;

		const baseFiles: TFile[] = [];

		for (const link of links) {
			const bracketsRemoved = link.slice(2, -2);
			const linkPath = getLinkpath(bracketsRemoved);

			if (!linkPath.endsWith(".base")) continue;

			const linkedFile = app.metadataCache.getFirstLinkpathDest(
				linkPath,
				file.path
			);

			if (!linkedFile) {
				continue;
			}

			baseFiles.push(linkedFile);
		}

		for (const key of Object.keys(frontmatter)) {
			if (!key.endsWith(".bf")) continue;

			const baseFile = baseFiles.find((file) => file.basename === key);
			if (!baseFile) continue;

			//
		}
	};
}
