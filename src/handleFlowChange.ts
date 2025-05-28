import { IChange } from "json-diff-ts";
import BaseflowPlugin from "main";
import { parseYaml, stringifyYaml, TFile } from "obsidian";
import { getChildNamePropertiesFromPaths, uniquePush } from "./util";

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

	switch (change.type) {
		case "ADD":
			await handleBaseAdd(change, baseFile, yamlData);
			break;
		case "REMOVE":
			await handleBaseRemove(change, baseFile, yamlData);
			break;
		case "UPDATE":
			await handleBaseUpdate(change, baseFile, yamlData);
			break;
	}

	await plugin.app.vault.modify(baseFile, stringifyYaml(yamlData));
}

async function handleBaseAdd(change: IChange, baseFile: TFile, yamlData: any) {
	const childNameProperties = getChildNamePropertiesFromPaths(
		change.value.childPaths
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

	if (!change.value.hasParent) return;

	const baseFilter = `contains(property.baseflow, "[[${baseFile.name}]]")`;

	const filters = yamlData.filters;

	if (!filters) {
		yamlData.filters = {
			and: [baseFilter],
		};
	} else {
		if (!filters.and) {
			filters.and = [baseFilter];
		} else {
			uniquePush(filters.and, baseFilter);
		}
	}

	// sort:
	// - column: property.entered-Untitled
	// 	direction: DESC

	if (!view.sort) {
		view.sort = [
			{
				column: `property.entered-${baseFile.basename}`,
				direction: "ASC",
			},
		];
	} else {
		// Wasn't working cause of object reference
		// uniquePush(view.sort, {
		// 	column: `property.entered-${baseFile.basename}`,
		// 	direction: "ASC",
		// });
		// Check if there's an element with the same column
		const existingSort = view.sort.find(
			(sort: any) =>
				sort.column === `property.entered-${baseFile.basename}`
		);
		if (!existingSort) {
			view.sort.push({
				column: `property.entered-${baseFile.basename}`,
				direction: "ASC",
			});
		}
	}

	if (!view.order) {
		view.order = [`entered-${baseFile.basename}`];
	} else {
		uniquePush(view.order, `entered-${baseFile.basename}`);
	}
}

async function handleBaseRemove(
	change: IChange,
	baseFile: TFile,
	yamlData: any
) {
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
	yamlData: any
) {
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

					const childNamePropertiesToAdd =
						getChildNamePropertiesFromPaths(childPathsToAdd);
					const childNamePropertiesToRemove =
						getChildNamePropertiesFromPaths(childPathsToRemove);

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
				{
					if (!subChange.value) return;

					const baseFilter = `contains(property.baseflow, "[[${baseFile.name}]]")`;

					const filters = yamlData.filters;

					if (!filters) {
						yamlData.filters = {
							and: [baseFilter],
						};
					} else {
						if (!filters.and) {
							filters.and = [baseFilter];
						} else {
							uniquePush(filters.and, baseFilter);
						}
					}

					const view = yamlData.views?.[0];

					if (!view) {
						yamlData.views = [
							{
								sort: [
									{
										column: `property.entered-${baseFile.basename}`,
										direction: "ASC",
									},
								],
							},
						];
					} else {
						const sort = view.sort;
						if (!sort) {
							view.sort = [
								{
									column: `property.entered-${baseFile.basename}`,
									direction: "ASC",
								},
							];
						} else {
							uniquePush(sort, {
								column: `property.entered-${baseFile.basename}`,
								direction: "ASC",
							});
						}
					}

					if (!view.order) {
						view.order = [`entered-${baseFile.basename}`];
					} else {
						uniquePush(view.order, `entered-${baseFile.basename}`);
					}
				}
				break;
		}
	}
}
