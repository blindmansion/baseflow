import { diff } from "json-diff-ts";
import BaseflowPlugin from "main";
import { getChildNamePropertiesFromPaths } from "./util";
import { BaseflowJson } from "./models";
import { Baseflow } from "./baseflow";

export async function rebuildVaultFlow(
	vaultFlowJson: BaseflowJson,
	canvasFlows: Record<string, BaseflowJson>,
	baseflow: Baseflow
): Promise<BaseflowJson> {
	// Log out current vault flow
	console.log("current vault flow", JSON.stringify(vaultFlowJson, null, 2));

	const newVaultFlowJson: BaseflowJson = {};

	for (const canvasFlow of Object.values(canvasFlows)) {
		for (const [path, childPaths] of Object.entries(canvasFlow)) {
			const existingChildPaths = newVaultFlowJson[path];

			if (existingChildPaths) {
				// Add each child path to the existing Record<string, true>
				for (const childPath of Object.keys(childPaths)) {
					existingChildPaths[childPath] = true;
				}
			} else {
				// Create new Record<string, true> from the childPaths
				newVaultFlowJson[path] = { ...childPaths };
			}
		}
	}

	const changes = diff(vaultFlowJson, newVaultFlowJson);

	// Log out changes
	console.log("changes", JSON.stringify(changes, null, 2));

	// Log out new vault flow
	console.log("new vault flow", JSON.stringify(newVaultFlowJson, null, 2));

	baseflow.applyChanges(changes);

	baseflow.log();

	return newVaultFlowJson;
}

function updateActivePropertiesToListenFor(plugin: BaseflowPlugin) {
	const allChildPaths = Object.values(plugin.vaultFlowJson).flatMap(
		(childPaths) => Object.keys(childPaths)
	);

	const activePropertiesToListenFor =
		getChildNamePropertiesFromPaths(allChildPaths);

	console.log("activePropertiesToListenFor", activePropertiesToListenFor);

	plugin.activePropertiesToListenFor = activePropertiesToListenFor;
}
