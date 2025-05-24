import {
	App,
	Plugin,
	PluginSettingTab,
	Setting,
	TFile,
	TFolder,
} from "obsidian";
import { diff, IChange } from "json-diff-ts";

// Remember to rename these classes and interfaces!

interface BaseflowSettings {
	basePath: string;
}

const DEFAULT_SETTINGS: BaseflowSettings = {
	basePath: "Baseflow",
};

type BaseflowEdge = {
	sourcePath: string;
	targetPath: string;
};

type BaseflowCanvas = Record<string, BaseflowEdge>;

interface ObsidianCanvasNode {
	id: string;
	type: string;
	file?: string;
}

interface ObsidianCanvasEdge {
	id: string;
	fromNode: string;
	toNode: string;
	fromEnd: "arrow" | "none" | undefined;
	toEnd: "arrow" | "none" | undefined;
}

interface ObsidianCanvas {
	nodes: ObsidianCanvasNode[];
	edges: ObsidianCanvasEdge[];
}

export default class Baseflow extends Plugin {
	settings: BaseflowSettings;
	sourcePathToTargetPaths: Map<string, Set<string>> = new Map();
	canvasCache: Map<string, BaseflowCanvas> = new Map();

	async onload() {
		await this.loadSettings();

		this.registerEvent(
			this.app.vault.on("create", async (abstractFile) => {
				if (!(abstractFile instanceof TFile)) {
					return;
				}

				const file = abstractFile as TFile;

				if (file.extension === "canvas") {
					await this.handleCanvasChange(file);
				}
			})
		);

		this.registerEvent(
			this.app.vault.on("modify", async (abstractFile) => {
				if (!(abstractFile instanceof TFile)) {
					return;
				}

				const file = abstractFile as TFile;

				if (file.extension === "md") {
					await this.handleMarkdownChange(file);
				} else if (file.extension === "canvas") {
					await this.handleCanvasChange(file);
				} else if (file.extension === "base") {
					await this.handleBaseChange(file);
				}
			})
		);

		// This adds a settings tab so the user can configure various aspects of the plugin
		this.addSettingTab(new BaseflowSettingTab(this.app, this));
	}

	onunload() {}

	obsidianCanvasToBaseflowCanvas(
		obsidianCanvas: ObsidianCanvas
	): BaseflowCanvas {
		const baseflowCanvas: BaseflowCanvas = {};
		const baseflowNodes: Record<string, string> = {};

		for (const node of obsidianCanvas.nodes) {
			// If it doesn't have a file key, skip
			if (!node.file) {
				continue;
			}

			baseflowNodes[node.id] = node.file;
		}

		const sourceTargetIds: Set<string> = new Set();

		for (const edge of obsidianCanvas.edges) {
			// If its fromNode id isn't in the nodes map, skip
			const sourcePath = baseflowNodes[edge.fromNode];
			if (!sourcePath) {
				continue;
			}

			// If its toNode id isn't in the nodes map, skip
			const targetPath = baseflowNodes[edge.toNode];
			if (!targetPath) {
				continue;
			}

			// If it's not a directed edge, skip
			if (!edgeIsDirected(edge)) {
				continue;
			}

			// If there's already an edge with the same source and target, skip
			const sourceTargetId = `${sourcePath}-${targetPath}`;
			if (sourceTargetIds.has(sourceTargetId)) {
				continue;
			}

			sourceTargetIds.add(sourceTargetId);

			baseflowCanvas[edge.id] = {
				sourcePath,
				targetPath,
			};
		}

		return baseflowCanvas;
	}

	async handleCanvasChange(file: TFile) {
		const content = await this.app.vault.cachedRead(file);
		const json = JSON.parse(content);

		const baseflowCanvas = this.obsidianCanvasToBaseflowCanvas(json);

		const cachedCanvas = this.canvasCache.get(file.path) ?? {};
		const changeSet = diff(cachedCanvas, baseflowCanvas);

		for (const change of changeSet) {
			this.handleBaseflowChange(change, cachedCanvas);
		}

		this.canvasCache.set(file.path, baseflowCanvas);
	}

	handleBaseflowChange(change: IChange, cachedBaseflow: BaseflowCanvas) {
		switch (change.type) {
			case "ADD": {
				const edge = change.value as BaseflowEdge;
				this.addBaseflowEdge(edge);
				break;
			}
			case "REMOVE": {
				const edge = change.value as BaseflowEdge;
				this.removeBaseflowEdge(edge);
				break;
			}
			case "UPDATE": {
				const edgeId = change.key;
				const oldEdge = cachedBaseflow[edgeId];

				if (!oldEdge) {
					throw new Error(
						`Edge ${edgeId} not found in cached baseflow`
					);
				}

				this.removeBaseflowEdge(oldEdge);

				const updatedEdge = { ...oldEdge };
				for (const update of change.changes || []) {
					updatedEdge[update.key as keyof BaseflowEdge] =
						update.value;
				}
				this.addBaseflowEdge(updatedEdge);
				break;
			}
		}

		// Log out new source path to target paths
		console.log(this.sourcePathToTargetPaths);
	}

	addBaseflowEdge(edge: BaseflowEdge) {
		const targetPaths = this.sourcePathToTargetPaths.get(edge.sourcePath);
		if (!targetPaths) {
			this.sourcePathToTargetPaths.set(
				edge.sourcePath,
				new Set([edge.targetPath])
			);
		} else {
			targetPaths.add(edge.targetPath);
		}
	}

	removeBaseflowEdge(edge: BaseflowEdge) {
		const targetPaths = this.sourcePathToTargetPaths.get(edge.sourcePath);
		if (!targetPaths) {
			return;
		}

		targetPaths.delete(edge.targetPath);
		if (targetPaths.size === 0) {
			this.sourcePathToTargetPaths.delete(edge.sourcePath);
		}
	}

	async handleMarkdownChange(file: TFile) {
		const processFn = (properties: Record<string, unknown>) => {
			// If there's not a "baseflow" key, return
			if (!properties.baseflow) {
				return;
			}

			// If baseflow isn't an array, return
			if (!Array.isArray(properties.baseflow)) {
				return;
			}

			// For each item in the baseflow array,
			for (const item of properties.baseflow) {
				// Remove double square brackets by slicing two characters from the start and end
				const name = item.slice(2, -2);

				let filePath = name;

				// If the name is a path, get the file in the base folder
				if (!name.includes("/")) {
					filePath = this.getFileInBaseFolderByName(name)?.path;
				}

				if (!filePath) {
					console.log("not found");
					continue;
				}

				console.log(filePath);

				const targetPaths = this.sourcePathToTargetPaths.get(filePath);
				if (!targetPaths) {
					continue;
				}

				for (const targetPath of targetPaths) {
					const targetAbstractFile =
						this.app.vault.getAbstractFileByPath(targetPath);

					if (!targetAbstractFile) {
						continue;
					}

					if (!(targetAbstractFile instanceof TFile)) {
						continue;
					}

					const targetFile = targetAbstractFile as TFile;

					const name = targetFile.basename;

					// Check the value of the yaml key with the name
					const value = properties[name];

					if (typeof value === "boolean" && value) {
						console.log("MOVED", name, value);
					}
				}
			}
		};

		this.app.fileManager.processFrontMatter(file, processFn);
	}

	async handleBaseChange(file: TFile) {}

	getFileInBaseFolderByName(name: string): TFile | null {
		const baseFolder = this.app.vault.getAbstractFileByPath(
			`${this.settings.basePath}`
		) as TFolder;

		return baseFolder.children.find(
			(child) => child.name === name
		) as TFile;
	}

	async loadSettings() {
		this.settings = Object.assign(
			{},
			DEFAULT_SETTINGS,
			await this.loadData()
		);
	}

	async saveSettings() {
		await this.saveData(this.settings);
	}
}

function edgeIsDirected(edge: ObsidianCanvasEdge) {
	return (
		(edge.fromEnd === "none" || edge.fromEnd === undefined) &&
		(edge.toEnd === "arrow" || edge.toEnd === undefined)
	);
}

class BaseflowSettingTab extends PluginSettingTab {
	plugin: Baseflow;

	constructor(app: App, plugin: Baseflow) {
		super(app, plugin);
		this.plugin = plugin;
	}

	display(): void {
		const { containerEl } = this;

		containerEl.empty();

		new Setting(containerEl)
			.setName("Base Path")
			.setDesc("The path to the base of your project")
			.addText((text) =>
				text
					.setPlaceholder("Enter your base path")
					.setValue(this.plugin.settings.basePath)
					.onChange(async (value) => {
						this.plugin.settings.basePath = value;
						await this.plugin.saveSettings();
					})
			);
	}
}
