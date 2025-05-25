import { getLinkpath, Plugin, TFile } from "obsidian";
import { diff } from "json-diff-ts";

interface BaseflowSettings {
	basePath: string;
}

const DEFAULT_SETTINGS: BaseflowSettings = {
	basePath: "Baseflow",
};

type BaseflowNodeData = {
	hasParent: boolean;
	childPaths: string[];
};

type Baseflow = Record<string, BaseflowNodeData>;

export default class BaseflowPlugin extends Plugin {
	settings: BaseflowSettings;
	loaded = false;
	canvasFlows: Record<string, Baseflow> = {};
	vaultFlow: Baseflow = {};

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
				const hasChanges = await this.handleCanvasCreateUpdate(file);
				if (hasChanges) {
					this.rebuildVaultFlow();
					console.log(
						"new vaultFlow",
						JSON.stringify(this.vaultFlow, null, 2)
					);
				}
				const end = performance.now();
				console.log(`Time taken: ${end - start} milliseconds`);
			})
		);

		this.registerEvent(
			this.app.vault.on("rename", (file, oldPath) => {
				if (!(file instanceof TFile)) return;
				if (file.extension !== "canvas") return;

				const oldCanvas = this.canvasFlows[oldPath];
				if (oldCanvas) {
					this.canvasFlows[file.path] = oldCanvas;
					delete this.canvasFlows[oldPath];
				}

				console.log(
					"canvasFlows",
					JSON.stringify(this.canvasFlows, null, 2)
				);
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
			await this.handleCanvasCreateUpdate(canvas);
		}

		this.rebuildVaultFlow();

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

	async handleCanvasCreateUpdate(file: TFile): Promise<boolean> {
		const content = await this.app.vault.cachedRead(file);
		const json = JSON.parse(content);

		const baseCanvasNodes = new Map<
			string,
			{
				path: string;
				hasParent: boolean;
				childPaths: string[];
			}
		>();

		for (const node of json.nodes) {
			if (node.type !== "file") continue;

			const filepath = node.file as string;

			if (!filepath.endsWith(".base")) continue;

			baseCanvasNodes.set(node.id, {
				path: filepath,
				hasParent: false,
				childPaths: [],
			});
		}

		let newCanvasFlow: Baseflow | undefined = undefined;

		if (baseCanvasNodes.size === 0) {
			newCanvasFlow = undefined;
		} else {
			let edgeExists = false;

			for (const edge of json.edges) {
				const sourceId = edge.fromNode;
				const targetId = edge.toNode;

				const sourceNode = baseCanvasNodes.get(sourceId);

				if (!sourceNode) continue;

				const targetNode = baseCanvasNodes.get(targetId);

				if (!targetNode) continue;

				if (sourceNode.path === targetNode.path) continue;

				uniquePush(sourceNode.childPaths, targetNode.path);
				targetNode.hasParent = true;
				edgeExists = true;
			}

			if (!edgeExists) {
				newCanvasFlow = undefined;
			} else {
				const canvasFlow: Baseflow = {};

				for (const node of baseCanvasNodes.values()) {
					if (!node.hasParent && node.childPaths.length === 0) {
						continue;
					}

					const existingNode = canvasFlow[node.path];

					if (existingNode) {
						existingNode.hasParent =
							node.hasParent || existingNode.hasParent;

						for (const childPath of node.childPaths) {
							uniquePush(existingNode.childPaths, childPath);
						}
					} else {
						canvasFlow[node.path] = {
							hasParent: node.hasParent,
							childPaths: [...node.childPaths],
						};
					}
				}

				if (Object.keys(canvasFlow).length === 0) {
					newCanvasFlow = undefined;
				} else {
					newCanvasFlow = canvasFlow;
				}
			}
		}

		// Compare with current state to detect changes
		const currentCanvasFlow = this.canvasFlows[file.path];

		const embeddedObjKeys = new Map();
		embeddedObjKeys.set(/\.childPaths$/, "$value");

		const changes = diff(currentCanvasFlow || {}, newCanvasFlow || {}, {
			embeddedObjKeys,
		});

		if (changes.length === 0) {
			return false; // No changes detected
		}

		// Apply the changes
		if (newCanvasFlow === undefined) {
			delete this.canvasFlows[file.path];
		} else {
			this.canvasFlows[file.path] = newCanvasFlow;
		}

		return true; // Changes detected
	}

	rebuildVaultFlow() {
		const previousVaultFlow = this.vaultFlow;
		this.vaultFlow = {};

		for (const canvasFlow of Object.values(this.canvasFlows)) {
			for (const [path, node] of Object.entries(canvasFlow)) {
				const existingNode = this.vaultFlow[path];

				if (existingNode) {
					existingNode.hasParent =
						node.hasParent || existingNode.hasParent;

					for (const childPath of node.childPaths) {
						uniquePush(existingNode.childPaths, childPath);
					}
				} else {
					this.vaultFlow[path] = {
						hasParent: node.hasParent,
						childPaths: [...node.childPaths],
					};
				}
			}
		}

		const embeddedObjKeys = new Map();
		embeddedObjKeys.set(/\.childPaths$/, "$value");

		const changes = diff(previousVaultFlow, this.vaultFlow, {
			embeddedObjKeys,
		});

		console.log("changes", JSON.stringify(changes, null, 2));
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

function uniquePush<T>(array: T[], item: T) {
	if (array.includes(item)) return;
	array.push(item);
}
