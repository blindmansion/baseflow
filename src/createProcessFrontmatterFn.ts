import { App, TFile } from "obsidian";
import { Baseflow, BaseHandleIdentifierType } from "./baseflow";
import { BaseNode } from "./baseNode";
import { TagNode } from "./tagNode";
import { FolderNode } from "./folderNode";
import { ViewportNode } from "./viewportNode";

export function processFrontmatterFn(
	app: App,
	frontmatter: Record<string, unknown>,
	baseflow: Baseflow,
	file: TFile
): {
	type: "move" | "view";
	data: string;
} | null {
	// Return if none of the keys end with ".baseflow"
	const hasBaseflowKey = Object.keys(frontmatter).some((key) =>
		key.endsWith(".baseflow")
	);

	if (!hasBaseflowKey) {
		return null;
	}

	// Find a key that ends with ".baseflow" and whose value is "true"
	const baseflowKey = Object.keys(frontmatter).find(
		(key) => key.endsWith(".baseflow") && frontmatter[key] === true
	);

	if (!baseflowKey) {
		return null;
	}

	// Delete the key from the frontmatter
	delete frontmatter[baseflowKey];

	const node = baseflow.getNodeFromIdentifier(
		baseflowKey,
		BaseHandleIdentifierType.TO_PROPERTY,
		file.path
	);

	if (!node) {
		return null;
	}

	if (node instanceof ViewportNode) {
		console.log("view!");
		return {
			type: "view",
			data: node.getContent(),
		};
	}

	const parents = node.getParents() as BaseNode[];
	const parentLinks = parents.map((p) => p.getLink());

	let currentBaseflowArray = frontmatter["baseflow"] as string[];

	if (currentBaseflowArray == undefined || currentBaseflowArray.length == 0) {
		currentBaseflowArray = [];
	}

	const currentBaseflowSet = new Set(currentBaseflowArray);

	// Filter out parentLinks from currentBaseflowArray
	for (const link of parentLinks) {
		currentBaseflowSet.delete(link);
	}

	if (node instanceof BaseNode) {
		// Add the link for the baseHandle to the currentBaseflowSet
		currentBaseflowSet.add(node.getLink());
	} else if (node instanceof TagNode) {
		// Add the tag to the properties
		if (!frontmatter.tags) {
			frontmatter.tags = [];
		}
		const tags = new Set(frontmatter.tags as string[]);
		tags.add(node.getBasename());
		frontmatter.tags = Array.from(tags);
	} else if (node instanceof FolderNode) {
		const folderNode = node as FolderNode;
		// Move the file to the folder
		return {
			type: "move",
			data: folderNode.getContent(),
		};
	}

	frontmatter["baseflow"] = Array.from(currentBaseflowSet);

	const parentEnteredProperties = parents.map((p) =>
		p.getEnteredPropertyName()
	);

	// Delete all parentEnteredProperties from the frontmatter
	parentEnteredProperties.forEach((property) => {
		delete frontmatter[property];
	});

	if (node instanceof BaseNode) {
		// Add the entered property for the baseHandle to the frontmatter
		frontmatter[node.getEnteredPropertyName()] = new Date().toISOString();
	}

	return null;
}
