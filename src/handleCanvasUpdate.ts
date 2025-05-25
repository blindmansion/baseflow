import { App, TFile } from "obsidian";
import { uniquePush } from "./util";
import { diff } from "json-diff-ts";
import { Baseflow } from "./models";

export async function handleCanvasUpdate(
	app: App,
	file: TFile,
	canvasFlows: Record<string, Baseflow>
): Promise<boolean> {
	const baseCanvasNodes = new Map<
		string,
		{
			path: string;
			hasParent: boolean;
			childPaths: string[];
		}
	>();

	const content = await app.vault.cachedRead(file);

	let json: any = {};

	if (content !== "") {
		json = JSON.parse(content);
	}

	if (json.nodes) {
		for (const node of json.nodes) {
			if (node.type !== "file") continue;

			const filepath = node.file as string;

			if (!filepath.endsWith(".base")) continue;

			baseCanvasNodes.set(node.id, {
				path: filepath,
				hasParent: false,
				childPaths: [],
			});
		}
	}

	let newCanvasFlow: Baseflow | undefined = undefined;

	if (baseCanvasNodes.size === 0) {
		newCanvasFlow = undefined;
	} else {
		let edgeExists = false;

		for (const edge of json.edges) {
			const sourceId = edge.fromNode;
			const targetId = edge.toNode;

			const sourceNode = baseCanvasNodes.get(sourceId);

			if (!sourceNode) continue;

			const targetNode = baseCanvasNodes.get(targetId);

			if (!targetNode) continue;

			if (sourceNode.path === targetNode.path) continue;

			uniquePush(sourceNode.childPaths, targetNode.path);
			targetNode.hasParent = true;
			edgeExists = true;
		}

		if (!edgeExists) {
			newCanvasFlow = undefined;
		} else {
			const canvasFlow: Baseflow = {};

			for (const node of baseCanvasNodes.values()) {
				if (!node.hasParent && node.childPaths.length === 0) {
					continue;
				}

				const existingNode = canvasFlow[node.path];

				if (existingNode) {
					existingNode.hasParent =
						node.hasParent || existingNode.hasParent;

					for (const childPath of node.childPaths) {
						uniquePush(existingNode.childPaths, childPath);
					}
				} else {
					canvasFlow[node.path] = {
						hasParent: node.hasParent,
						childPaths: [...node.childPaths],
					};
				}
			}

			if (Object.keys(canvasFlow).length === 0) {
				newCanvasFlow = undefined;
			} else {
				newCanvasFlow = canvasFlow;
			}
		}
	}

	const currentCanvasFlow = canvasFlows[file.path];

	const embeddedObjKeys = new Map();
	embeddedObjKeys.set(/\.childPaths$/, "$value");

	const changes = diff(currentCanvasFlow || {}, newCanvasFlow || {}, {
		embeddedObjKeys,
	});

	if (changes.length === 0) {
		return false; // No changes detected
	}

	// Apply the changes
	if (newCanvasFlow === undefined) {
		delete canvasFlows[file.path];
	} else {
		canvasFlows[file.path] = newCanvasFlow;
	}

	return true; // Changes detected
}
