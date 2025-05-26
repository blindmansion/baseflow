import { IChange } from "json-diff-ts";
import BaseflowPlugin from "main";
import { parseYaml, stringifyYaml, TFile } from "obsidian";
import { BaseflowNodeData } from "./models";
import { uniquePush } from "./util";

export async function handleFlowChanges(
	plugin: BaseflowPlugin,
	changes: IChange[]
) {
	for (const change of changes) {
		await handleFlowChange(plugin, change);
	}
}

async function handleFlowChange(plugin: BaseflowPlugin, change: IChange) {
	const path = change.key;

	if (!path.endsWith(".base")) return;

	const baseFile = plugin.app.vault.getFileByPath(path);

	if (!baseFile) return;

	const content = await plugin.app.vault.read(baseFile);
	const yamlData = parseYaml(content);
	console.log("before", JSON.stringify(yamlData, null, 2));

	const flowData = plugin.vaultFlow[path];

	if (!flowData && change.type !== "REMOVE") {
		throw new Error("Flow data not found");
	}

	switch (change.type) {
		case "ADD":
			await handleBaseAdd(change, baseFile, flowData, yamlData);
			break;
		case "REMOVE":
			await handleBaseRemove(change, baseFile, flowData, yamlData);
			break;
		case "UPDATE":
			await handleBaseUpdate(change, baseFile, flowData, yamlData);
			break;
	}

	console.log("after", JSON.stringify(yamlData, null, 2));

	await plugin.app.vault.modify(baseFile, stringifyYaml(yamlData));
}

async function handleBaseAdd(
	change: IChange,
	baseFile: TFile,
	flowData: BaseflowNodeData,
	yamlData: any
) {
	const childNameProperties = getChildNamePropertiesFromPaths(
		flowData.childPaths
	);

	const view = yamlData.views?.[0];

	if (!view) {
		yamlData.views = [
			{
				order: ["file.name", ...childNameProperties],
			},
		];
	} else {
		const order = view.order;
		if (!order) {
			view.order = ["file.name", ...childNameProperties];
		} else {
			for (const childNameProperty of childNameProperties) {
				uniquePush(order, childNameProperty);
			}
		}
	}
}

async function handleBaseRemove(
	change: IChange,
	baseFile: TFile,
	flowData: BaseflowNodeData,
	yamlData: any
) {
	console.log("handleBaseRemove", JSON.stringify(change, null, 2));

	const childNameProperties = getChildNamePropertiesFromPaths(
		change.value.childPaths
	);

	const view = yamlData.views?.[0];

	if (!view) {
		return;
	} else {
		const order = view.order;
		if (!order) {
			return;
		} else {
			// Filter out the childNameProperties from the order
			view.order = order.filter(
				(property: string) => !childNameProperties.includes(property)
			);
		}
	}
}

async function handleBaseUpdate(
	change: IChange,
	baseFile: TFile,
	flowData: BaseflowNodeData,
	yamlData: any
) {
	console.log("handleBaseUpdate", JSON.stringify(change, null, 2));

	if (!change.changes) return;

	for (const subChange of change.changes) {
		if (subChange.type !== "UPDATE")
			throw new Error("Only UPDATE is supported");

		switch (subChange.key) {
			case "childPaths":
				{
					if (!subChange.changes) return;

					const childPathChanges = subChange.changes;

					const childPathsToAdd = [];
					const childPathsToRemove = [];

					for (const childPathChange of childPathChanges) {
						if (childPathChange.type === "ADD") {
							childPathsToAdd.push(childPathChange.value);
						} else if (childPathChange.type === "REMOVE") {
							childPathsToRemove.push(childPathChange.value);
						}
					}

					console.log("childPathsToAdd", childPathsToAdd);
					console.log("childPathsToRemove", childPathsToRemove);

					const childNamePropertiesToAdd =
						getChildNamePropertiesFromPaths(childPathsToAdd);
					const childNamePropertiesToRemove =
						getChildNamePropertiesFromPaths(childPathsToRemove);

					console.log(
						"childNamePropertiesToAdd",
						childNamePropertiesToAdd
					);
					console.log(
						"childNamePropertiesToRemove",
						childNamePropertiesToRemove
					);

					const view = yamlData.views?.[0];

					if (!view) {
						yamlData.views = [
							{
								order: [
									"file.name",
									...childNamePropertiesToAdd,
								],
							},
						];
					} else {
						const order = view.order;
						if (!order) {
							view.order = [
								"file.name",
								...childNamePropertiesToAdd,
							];
						} else {
							for (const childNameProperty of childNamePropertiesToAdd) {
								uniquePush(order, childNameProperty);
							}
							view.order = order.filter(
								(property: string) =>
									!childNamePropertiesToRemove.includes(
										property
									)
							);
						}
					}
				}
				break;
			case "hasParent":
				console.log("hasParent", subChange.value);
				break;
		}
	}
}

function getChildNamePropertiesFromPaths(childPaths: string[]): string[] {
	const childNameProperties: string[] = [];

	for (const childPath of childPaths) {
		const childName = childPath.split("/").pop()?.split(".")[0];
		if (childName) {
			uniquePush(childNameProperties, childName);
		}
	}

	return childNameProperties;
}
