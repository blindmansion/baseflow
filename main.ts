import { Plugin, TFile } from "obsidian";
import { diff } from "json-diff-ts";
import { handleCanvasUpdate } from "src/handleCanvasUpdate";
import { uniquePush } from "src/util";
import { BaseflowSettings, Baseflow, DEFAULT_SETTINGS } from "src/models";
import { createProcessFrontmatterFn } from "src/createProcessFrontmatterFn";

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
				this.handleNoteUpdate(file);
			})
		);

		this.registerEvent(
			this.app.vault.on("modify", async (file) => {
				if (!(file instanceof TFile)) return;
				if (file.extension !== "canvas") return;
				const start = performance.now();
				const hasChanges = await handleCanvasUpdate(
					this.app,
					file,
					this.canvasFlows
				);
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
			await handleCanvasUpdate(this.app, canvas, this.canvasFlows);
		}

		this.rebuildVaultFlow();

		for (const base of baseFiles) {
			this.handleBaseUpdate(base);
		}

		for (const note of noteFiles) {
			this.handleNoteUpdate(note);
		}

		this.loaded = true;
	}

	handleNoteUpdate(file: TFile) {
		const processFn = createProcessFrontmatterFn(this.app, file);
		this.app.fileManager.processFrontMatter(file, processFn);
	}

	handleBaseUpdate(file: TFile) {
		console.log("base create update");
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
