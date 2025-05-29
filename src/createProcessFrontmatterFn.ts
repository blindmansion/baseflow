import { App } from "obsidian";
import { Baseflow, BaseHandleIdentifierType } from "./baseflow";
import { BaseHandle } from "./baseHandle";

export function processFrontmatterFn(
	app: App,
	frontmatter: Record<string, unknown>,
	baseflow: Baseflow,
	filePath: string,
	setBasesToUpdateFn: (bases: BaseHandle[]) => void
): void {
	// Return if none of the keys end with ".baseflow"
	const hasBaseflowKey = Object.keys(frontmatter).some((key) =>
		key.endsWith(".baseflow")
	);

	if (!hasBaseflowKey) {
		return;
	}

	// Find a key that ends with ".baseflow" and whose value is "true"
	const baseflowKey = Object.keys(frontmatter).find(
		(key) => key.endsWith(".baseflow") && frontmatter[key] === true
	);

	if (!baseflowKey) {
		return;
	}

	// Delete the key from the frontmatter
	delete frontmatter[baseflowKey];

	// Get handle
	const baseHandle = baseflow.getHandleFromIdentifier(
		baseflowKey,
		BaseHandleIdentifierType.TO_PROPERTY,
		filePath
	);

	if (!baseHandle) {
		return;
	}

	const parents = baseHandle.getParents();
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

	// Add the link for the baseHandle to the currentBaseflowSet
	currentBaseflowSet.add(baseHandle.getLink());

	frontmatter["baseflow"] = Array.from(currentBaseflowSet);

	const parentEnteredProperties = parents.map((p) =>
		p.getEnteredPropertyName()
	);

	// Delete all parentEnteredProperties from the frontmatter
	parentEnteredProperties.forEach((property) => {
		delete frontmatter[property];
	});

	// Add the entered property for the baseHandle to the frontmatter
	frontmatter[baseHandle.getEnteredPropertyName()] = new Date().toISOString();

	setBasesToUpdateFn([baseHandle, ...parents]);
}
