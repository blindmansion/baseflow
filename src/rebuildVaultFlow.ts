import { diff } from "json-diff-ts";
import BaseflowPlugin from "main";
import { getChildNamePropertiesFromPaths, uniquePush } from "./util";
import { handleFlowChanges } from "./handleFlowChange";

export async function rebuildVaultFlow(plugin: BaseflowPlugin): Promise<void> {
	const previousVaultFlow = plugin.vaultFlow;
	plugin.vaultFlow = {};

	for (const canvasFlow of Object.values(plugin.canvasFlows)) {
		for (const [path, node] of Object.entries(canvasFlow)) {
			const existingNode = plugin.vaultFlow[path];

			if (existingNode) {
				existingNode.hasParent =
					node.hasParent || existingNode.hasParent;

				for (const childPath of node.childPaths) {
					uniquePush(existingNode.childPaths, childPath);
				}
			} else {
				plugin.vaultFlow[path] = {
					hasParent: node.hasParent,
					childPaths: [...node.childPaths],
				};
			}
		}
	}

	const embeddedObjKeys = new Map();
	embeddedObjKeys.set(/\.childPaths$/, "$value");

	const changes = diff(previousVaultFlow, plugin.vaultFlow, {
		embeddedObjKeys,
	});

	await handleFlowChanges(plugin, changes);

	updateActivePropertiesToListenFor(plugin);
}

function updateActivePropertiesToListenFor(plugin: BaseflowPlugin) {
	const allChildPaths = Object.values(plugin.vaultFlow).flatMap(
		(node) => node.childPaths
	);

	const activePropertiesToListenFor =
		getChildNamePropertiesFromPaths(allChildPaths);

	console.log("activePropertiesToListenFor", activePropertiesToListenFor);

	plugin.activePropertiesToListenFor = activePropertiesToListenFor;
}
