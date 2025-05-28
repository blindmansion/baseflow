import { Plugin, TFile } from "obsidian";
import { Baseflow } from "src/baseflow";
import { processFrontmatterFn } from "src/createProcessFrontmatterFn";
import { handleCanvasUpdate } from "src/handleCanvasUpdate";
import { BaseflowSettings, DEFAULT_SETTINGS, BaseflowJson } from "src/models";
import { rebuildVaultFlow } from "src/rebuildVaultFlow";

export default class BaseflowPlugin extends Plugin {
	settings: BaseflowSettings;
	loaded = false;
	canvasFlows: Record<string, BaseflowJson> = {};
	vaultFlowJson: BaseflowJson = {};
	baseflow: Baseflow = new Baseflow(this.app);
	activePropertiesToListenFor: string[] = [];
	templateFilePath = "Baseflow Template.md";

	async onload() {
		await this.loadSettings();

		this.app.workspace.onLayoutReady(() => {
			this.onLayoutReadyCallback();
		});

		this.registerEvent(
			this.app.metadataCache.on("changed", (file, data, cache) => {
				this.handleNoteUpdate(file);
			})
		);

		this.registerEvent(
			this.app.vault.on("modify", async (file) => {
				if (!(file instanceof TFile)) return;
				if (file.extension !== "canvas") return;
				const hasChanges = await handleCanvasUpdate(
					this.app,
					file,
					this.canvasFlows
				);

				if (hasChanges) {
					this.vaultFlowJson = await rebuildVaultFlow(
						this.vaultFlowJson,
						this.canvasFlows,
						this.baseflow
					);
				}
			})
		);

		this.registerEvent(
			this.app.vault.on("delete", async (file) => {
				if (!(file instanceof TFile)) return;
				if (file.extension !== "canvas") return;
				delete this.canvasFlows[file.path];

				this.vaultFlowJson = await rebuildVaultFlow(
					this.vaultFlowJson,
					this.canvasFlows,
					this.baseflow
				);
			})
		);

		this.registerEvent(
			this.app.vault.on("rename", async (file, oldPath) => {
				if (!(file instanceof TFile)) return;
				if (file.extension !== "canvas") return;

				const oldCanvas = this.canvasFlows[oldPath];
				if (oldCanvas) {
					this.canvasFlows[file.path] = oldCanvas;
					delete this.canvasFlows[oldPath];

					this.vaultFlowJson = await rebuildVaultFlow(
						this.vaultFlowJson,
						this.canvasFlows,
						this.baseflow
					);
				}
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

		this.vaultFlowJson = await rebuildVaultFlow(
			this.vaultFlowJson,
			this.canvasFlows,
			this.baseflow
		);

		for (const note of noteFiles) {
			this.handleNoteUpdate(note);
		}

		this.loaded = true;
	}

	handleNoteUpdate(file: TFile) {
		this.app.fileManager.processFrontMatter(file, (frontmatter) => {
			processFrontmatterFn(frontmatter, this);
		});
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
