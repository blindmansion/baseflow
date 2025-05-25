import { diff } from "json-diff-ts";
import { uniquePush } from "./util";
import { Baseflow } from "./models";

export function rebuildVaultFlow(
	vaultFlow: Baseflow,
	canvasFlows: Record<string, Baseflow>
) {
	const previousVaultFlow = vaultFlow;
	vaultFlow = {};

	for (const canvasFlow of Object.values(canvasFlows)) {
		for (const [path, node] of Object.entries(canvasFlow)) {
			const existingNode = vaultFlow[path];

			if (existingNode) {
				existingNode.hasParent =
					node.hasParent || existingNode.hasParent;

				for (const childPath of node.childPaths) {
					uniquePush(existingNode.childPaths, childPath);
				}
			} else {
				vaultFlow[path] = {
					hasParent: node.hasParent,
					childPaths: [...node.childPaths],
				};
			}
		}
	}

	const embeddedObjKeys = new Map();
	embeddedObjKeys.set(/\.childPaths$/, "$value");

	const changes = diff(previousVaultFlow, vaultFlow, {
		embeddedObjKeys,
	});

	console.log("changes", JSON.stringify(changes, null, 2));
}
