import { getLinkpath, Plugin, TFile } from "obsidian";

// Remember to rename these classes and interfaces!

interface BaseflowSettings {
	basePath: string;
}

const DEFAULT_SETTINGS: BaseflowSettings = {
	basePath: "Baseflow",
};

type BaseflowNodeData = {
	hasParent: boolean;
	childrenPaths: Set<string>;
};

type Baseflow = Map<string, BaseflowNodeData>;

export default class BaseflowPlugin extends Plugin {
	settings: BaseflowSettings;
	loaded = false;
	canvasFlows: Map<string, Baseflow> = new Map();
	vaultFlow: Baseflow = new Map();

	async onload() {
		await this.loadSettings();

		this.app.workspace.onLayoutReady(() => {
			this.onLayoutReadyCallback();
		});

		this.registerEvent(
			this.app.metadataCache.on("changed", (file, data, cache) => {
				if (!cache.frontmatterLinks) return;
				this.handleNoteCreateUpdate(file);
			})
		);

		this.registerEvent(
			this.app.vault.on("modify", async (file) => {
				if (!(file instanceof TFile)) return;
				if (file.extension !== "canvas") return;
				const start = performance.now();
				await this.handleCanvasCreateUpdate(file);
				const end = performance.now();
				console.log(`Time taken: ${end - start} milliseconds`);
			})
		);
	}

	async onLayoutReadyCallback() {
		const noteFiles: TFile[] = [];
		const baseFiles: TFile[] = [];
		const canvasFiles: TFile[] = [];

		for (const file of this.app.vault.getFiles()) {
			if (!(file instanceof TFile)) continue;
			switch (file.extension) {
				case "md":
					noteFiles.push(file);
					break;
				case "base":
					baseFiles.push(file);
					break;
				case "canvas":
					canvasFiles.push(file);
					break;
			}
		}

		for (const canvas of canvasFiles) {
			await this.handleCanvasCreateUpdate(canvas, false);
		}

		this.rebuildVaultFlow();

		console.log(this.canvasFlows);
		console.log(this.vaultFlow);

		for (const base of baseFiles) {
			this.handleBaseCreateUpdate(base);
		}

		for (const note of noteFiles) {
			this.handleNoteCreateUpdate(note);
		}

		this.loaded = true;
	}

	handleNoteCreateUpdate(file: TFile) {
		const processFn = this.createProcessFrontmatterFn(file);
		this.app.fileManager.processFrontMatter(file, processFn);
	}

	handleBaseCreateUpdate(file: TFile) {
		console.log("base create update");
	}

	async handleCanvasCreateUpdate(file: TFile, rebuildVaultFlow = true) {
		const content = await this.app.vault.cachedRead(file);
		const json = JSON.parse(content);

		const baseCanvasNodes = new Map<
			string,
			{
				path: string;
				hasParent: boolean;
				childrenPaths: Set<string>;
			}
		>();

		for (const node of json.nodes) {
			if (node.type !== "file") continue;

			const filepath = node.file as string;

			if (!filepath.endsWith(".base")) continue;

			baseCanvasNodes.set(node.id, {
				path: filepath,
				hasParent: false,
				childrenPaths: new Set(),
			});
		}

		if (baseCanvasNodes.size === 0) {
			this.canvasFlows.delete(file.path);
			return;
		}

		let edgeExists = false;

		for (const edge of json.edges) {
			const sourceId = edge.fromNode;
			const targetId = edge.toNode;

			const sourceNode = baseCanvasNodes.get(sourceId);

			if (!sourceNode) continue;

			const targetNode = baseCanvasNodes.get(targetId);

			if (!targetNode) continue;

			if (sourceNode.path === targetNode.path) continue;

			sourceNode.childrenPaths.add(targetNode.path);
			targetNode.hasParent = true;
			edgeExists = true;
		}

		if (!edgeExists) {
			this.canvasFlows.delete(file.path);
			return;
		}

		const canvasFlow = new Map<string, BaseflowNodeData>();

		for (const node of baseCanvasNodes.values()) {
			if (!node.hasParent && node.childrenPaths.size === 0) {
				continue;
			}

			const existingNode = canvasFlow.get(node.path);

			if (existingNode) {
				existingNode.hasParent =
					node.hasParent || existingNode.hasParent;

				for (const childPath of node.childrenPaths) {
					existingNode.childrenPaths.add(childPath);
				}
			} else {
				canvasFlow.set(node.path, {
					hasParent: node.hasParent,
					childrenPaths: node.childrenPaths,
				});
			}
		}

		if (canvasFlow.size === 0) {
			this.canvasFlows.delete(file.path);
			console.log(this.canvasFlows);
			return;
		}

		this.canvasFlows.set(file.path, canvasFlow);

		if (rebuildVaultFlow) {
			this.rebuildVaultFlow();
			console.log("rebuilt vault flow", this.vaultFlow);
		}
	}

	rebuildVaultFlow() {
		this.vaultFlow = new Map();

		for (const canvasFlow of this.canvasFlows.values()) {
			for (const [path, node] of canvasFlow.entries()) {
				const existingNode = this.vaultFlow.get(path);

				if (existingNode) {
					existingNode.hasParent =
						node.hasParent || existingNode.hasParent;

					for (const childPath of node.childrenPaths) {
						existingNode.childrenPaths.add(childPath);
					}
				} else {
					this.vaultFlow.set(path, {
						hasParent: node.hasParent,
						childrenPaths: node.childrenPaths,
					});
				}
			}
		}
	}

	createProcessFrontmatterFn(file: TFile): (frontmatter: any) => void {
		return (frontmatter: any) => {
			console.log("frontmatter check");
			if (!frontmatter.baseflow) return;
			if (!Array.isArray(frontmatter.baseflow)) return;

			const links = frontmatter.baseflow;

			const baseFiles: TFile[] = [];

			for (const link of links) {
				const bracketsRemoved = link.slice(2, -2);
				const linkPath = getLinkpath(bracketsRemoved);

				if (!linkPath.endsWith(".base")) continue;

				const linkedFile = this.app.metadataCache.getFirstLinkpathDest(
					linkPath,
					file.path
				);

				if (!linkedFile) {
					continue;
				}

				baseFiles.push(linkedFile);
			}

			for (const key of Object.keys(frontmatter)) {
				if (!key.endsWith(".bf")) continue;

				const baseFile = baseFiles.find(
					(file) => file.basename === key
				);
				if (!baseFile) continue;

				//
			}
		};
	}

	onunload() {}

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
