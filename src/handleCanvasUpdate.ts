import { App, TFile } from "obsidian";
import { diff } from "json-diff-ts";
import { BaseflowJson } from "./models";

interface CanvasNode {
	id: string;
	type: string;
	file?: string;
	text?: string;
}

interface CanvasEdge {
	fromNode: string;
	toNode: string;
}

interface CanvasJson {
	nodes?: CanvasNode[];
	edges?: CanvasEdge[];
}

function getTagFromText(text: string): string | null {
	if (!text.startsWith("#")) {
		return null;
	}

	const withoutHash = text.slice(1);
	const match = withoutHash.match(/^[A-Za-z0-9/_-]+/);
	if (!match) {
		return null;
	}

	return `#${match[0]}`;
}

export async function handleCanvasUpdate(
	app: App,
	file: TFile,
	canvasFlows: Record<string, BaseflowJson>
): Promise<boolean> {
	const content = await app.vault.cachedRead(file);

	// Parse canvas content
	let json: CanvasJson = {};
	if (content !== "") {
		json = JSON.parse(content);
	}

	// Extract base file nodes from canvas
	const baseCanvasNodes = new Map<
		string,
		{
			content: string;
			isBase: boolean;
		}
	>();
	if (json.nodes) {
		for (const node of json.nodes) {
			if (node.type === "file") {
				if (node.file?.endsWith(".base")) {
					baseCanvasNodes.set(node.id, {
						content: node.file,
						isBase: true,
					});
				}
				// Viewport node, use id as content
				else if (node.file?.endsWith(".md")) {
					baseCanvasNodes.set(node.id, {
						content: `${file.path}#${node.id}`,
						isBase: false,
					});
				}
			} else if (node.type === "text") {
				const nodeText = node.text ?? "";
				// For tag or folder nodes, which shouldn't contain newlines
				if (nodeText.startsWith("#") || nodeText.startsWith("/")) {
					const text = getTagFromText(nodeText);
					if (!text) {
						continue;
					}

					baseCanvasNodes.set(node.id, {
						content: text,
						isBase: false,
					});
				}
				// Viewport node, so we use the id as the content
				else if (nodeText === "") {
					baseCanvasNodes.set(node.id, {
						content: `${file.path}#${node.id}`,
						isBase: false,
					});
				}
			}
		}
	}

	// Build new canvas flow from edges
	const newCanvasFlow: BaseflowJson = {};
	if (baseCanvasNodes.size > 0 && json.edges) {
		for (const edge of json.edges) {
			const sourceData = baseCanvasNodes.get(edge.fromNode);
			const targetData = baseCanvasNodes.get(edge.toNode);

			if (!sourceData?.isBase) {
				continue;
			}

			if (!targetData) {
				continue;
			}

			const sourceContent = sourceData.content;
			const targetContent = targetData?.content;

			// Initialize source path if it doesn't exist
			if (!newCanvasFlow[sourceContent]) {
				newCanvasFlow[sourceContent] = {};
			}

			// Add target as child (Set-like behavior with Record<string, true>)
			newCanvasFlow[sourceContent][targetContent] = true;

			// If child path doesn't exist, add it
			if (!newCanvasFlow[targetContent]) {
				newCanvasFlow[targetContent] = {};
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
