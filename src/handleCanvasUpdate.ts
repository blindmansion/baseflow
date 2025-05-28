import { App, TFile } from "obsidian";
import { diff } from "json-diff-ts";
import { BaseflowJson } from "./models";

export async function handleCanvasUpdate(
	app: App,
	file: TFile,
	canvasFlows: Record<string, BaseflowJson>
): Promise<boolean> {
	const content = await app.vault.cachedRead(file);

	// Parse canvas content
	let json: any = {};
	if (content !== "") {
		json = JSON.parse(content);
	}

	// Extract base file nodes from canvas
	const baseCanvasNodes = new Map<string, string>(); // nodeId -> filePath
	if (json.nodes) {
		for (const node of json.nodes) {
			if (node.type === "file" && node.file?.endsWith(".base")) {
				baseCanvasNodes.set(node.id, node.file);
			}
		}
	}

	// Build new canvas flow from edges
	const newCanvasFlow: BaseflowJson = {};
	if (baseCanvasNodes.size > 0 && json.edges) {
		for (const edge of json.edges) {
			const sourcePath = baseCanvasNodes.get(edge.fromNode);
			const targetPath = baseCanvasNodes.get(edge.toNode);

			// Skip if either node isn't a base file or if it's a self-reference
			if (!sourcePath || !targetPath || sourcePath === targetPath) {
				continue;
			}

			// Initialize source path if it doesn't exist
			if (!newCanvasFlow[sourcePath]) {
				newCanvasFlow[sourcePath] = {};
			}

			// Add target as child (Set-like behavior with Record<string, true>)
			newCanvasFlow[sourcePath][targetPath] = true;

			// If child path doesn't exist, add it
			if (!newCanvasFlow[targetPath]) {
				newCanvasFlow[targetPath] = {};
			}
		}
	}

	// Compare with current flow
	const currentCanvasFlow = canvasFlows[file.path] || {};
	const changes = diff(currentCanvasFlow, newCanvasFlow);

	if (changes.length === 0) {
		return false; // No changes detected
	}

	// Apply changes
	if (Object.keys(newCanvasFlow).length === 0) {
		delete canvasFlows[file.path];
	} else {
		canvasFlows[file.path] = newCanvasFlow;
	}

	return true; // Changes detected
}
