import { parseYaml, stringifyYaml } from "obsidian";

import BaseflowPlugin from "main";
import { TFile } from "obsidian";
import { uniquePush } from "src/util";

export async function ensureBaseYamlCorrect(
	plugin: BaseflowPlugin,
	file: TFile
) {
	const content = await plugin.app.vault.read(file);
	const data = parseYaml(content);
	console.log("before", JSON.stringify(data, null, 2));

	const baseFilter = `contains(property.baseflow, "[[${file.name}]]")`;

	const filters = data.filters;

	if (!filters) {
		data.filters = {
			and: [baseFilter],
		};
	} else {
		if (!filters.and) {
			filters.and = [baseFilter];
		} else {
			uniquePush(filters.and, baseFilter);
		}
	}

	// Get the child paths of the base in the flow
	const childPaths = plugin.vaultFlow[file.path]?.childPaths;

	if (childPaths) {
		for (const childPath of childPaths) {
			const childName = childPath.split("/").pop()?.split(".")[0];
			if (childName) {
				const view = data.views?.[0];

				if (!view) {
					data.views = [
						{
							order: ["file.name", childName],
						},
					];
				} else {
					const order = view.order;
					if (!order) {
						view.order = ["file.name", childName];
					} else {
						uniquePush(order, "file.name");
						uniquePush(order, childName);
					}
				}
			}
		}
	}

	console.log("after", JSON.stringify(data, null, 2));

	await plugin.app.vault.modify(file, stringifyYaml(data));
}
