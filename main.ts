import { App, Plugin, PluginSettingTab, Setting, TFile } from "obsidian";

// Remember to rename these classes and interfaces!

interface BaseflowSettings {
	basePath: string;
}

const DEFAULT_SETTINGS: BaseflowSettings = {
	basePath: "Baseflow",
};

interface FlowEdge {
	fromPath: string;
	toPath: string;
}

export default class Baseflow extends Plugin {
	settings: BaseflowSettings;
	edgeIdToFlowEdge: Map<string, FlowEdge> = new Map();
	sourcePathToTargetPaths: Map<string, Set<string>> = new Map();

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

	async handleCanvasChange(file: TFile) {
		const start = performance.now();

		const content = await this.app.vault.cachedRead(file);
		const json = JSON.parse(content);

		const nodes = json.nodes;
		const baseflowNodes = nodes.filter(
			(node: { type: string; file: string }) =>
				node.type === "file" &&
				node.file.startsWith(this.settings.basePath) &&
				node.file.endsWith(".base")
		);

		const baseflowNodeMap = new Map();
		for (const node of baseflowNodes) {
			baseflowNodeMap.set(node.id, node);
		}

		for (const edge of json.edges) {
			if (!edgeIsDirected(edge)) {
				this.checkRemoveFlowEdge(edge.id);
				continue;
			}

			const sourceNode = baseflowNodeMap.get(edge.fromNode);
			if (!sourceNode) {
				this.checkRemoveFlowEdge(edge.id);
				continue;
			}

			const targetNode = baseflowNodeMap.get(edge.toNode);
			if (!targetNode) {
				this.checkRemoveFlowEdge(edge.id);
				continue;
			}

			this.addFlowEdge(edge.id, {
				fromPath: sourceNode.file,
				toPath: targetNode.file,
			});
		}

		console.log(performance.now() - start);
		console.log(this.edgeIdToFlowEdge);
		console.log(this.sourcePathToTargetPaths);
	}

	checkRemoveFlowEdge(edgeId: string) {
		const edge = this.edgeIdToFlowEdge.get(edgeId);
		if (!edge) {
			return;
		}

		const targetPaths = this.sourcePathToTargetPaths.get(edge.fromPath);
		if (!targetPaths) {
			this.edgeIdToFlowEdge.delete(edgeId);
			return;
		}

		targetPaths.delete(edge.toPath);
		if (targetPaths.size === 0) {
			this.sourcePathToTargetPaths.delete(edge.fromPath);
		}

		this.edgeIdToFlowEdge.delete(edgeId);
	}

	addFlowEdge(edgeId: string, edge: FlowEdge) {
		this.edgeIdToFlowEdge.set(edgeId, edge);

		const targetPaths = this.sourcePathToTargetPaths.get(edge.fromPath);
		if (!targetPaths) {
			this.sourcePathToTargetPaths.set(
				edge.fromPath,
				new Set([edge.toPath])
			);
		} else {
			targetPaths.add(edge.toPath);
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

			// For each item in the baseflow array, log
			for (const item of properties.baseflow) {
				console.log(item);
			}
		};

		this.app.fileManager.processFrontMatter(file, processFn);
	}

	async handleBaseChange(file: TFile) {}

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

interface Edge {
	fromEnd: "arrow" | "none" | undefined;
	toEnd: "arrow" | "none" | undefined;
}

function edgeIsDirected(edge: Edge) {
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
