import { diff, IChange } from "json-diff-ts";
import { BaseflowJson } from "./models";

export async function rebuildVaultFlow(
	vaultFlowJson: BaseflowJson,
	canvasFlows: Record<string, BaseflowJson>
): Promise<{
	json: BaseflowJson;
	changes: IChange[];
}> {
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

	return {
		json: newVaultFlowJson,
		changes,
	};
}
