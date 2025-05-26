import { Plugin, TFile, stringifyYaml } from "obsidian";
import { createProcessFrontmatterFn } from "src/createProcessFrontmatterFn";
import { handleCanvasUpdate } from "src/handleCanvasUpdate";
import { BaseflowSettings, Baseflow, DEFAULT_SETTINGS } from "src/models";
import { rebuildVaultFlow } from "src/rebuildVaultFlow";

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
				const hasChanges = await handleCanvasUpdate(
					this.app,
					file,
					this.canvasFlows
				);

				if (hasChanges) {
					await rebuildVaultFlow(this);
				}
			})
		);

		this.registerEvent(
			this.app.vault.on("delete", async (file) => {
				if (!(file instanceof TFile)) return;
				if (file.extension !== "canvas") return;
				delete this.canvasFlows[file.path];

				await rebuildVaultFlow(this);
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

					await rebuildVaultFlow(this);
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

		await rebuildVaultFlow(this);

		for (const note of noteFiles) {
			this.handleNoteUpdate(note);
		}

		this.loaded = true;
	}

	async writeTemplateFile() {
		const file = this.app.vault.getFileByPath("Baseflow Template.md");
		if (!file) {
			await this.app.vault.create(
				"Baseflow Template.md",
				this.getTemplateFileContent()
			);
		} else {
			await this.app.vault.modify(file, this.getTemplateFileContent());
		}
	}

	getTemplateFileContent(): string {
		let content = "---\n";

		for (const [key, value] of Object.entries(this.vaultFlow)) {
			const name = key.split("/").pop()?.split(".")[0];
			if (!name) continue;
			if (!value.hasParent) continue;
			content += `${stringifyYaml({
				[name]: false,
			})}\n`;
		}
		content += "---\n";
		return content;
	}

	handleNoteUpdate(file: TFile) {
		const processFn = createProcessFrontmatterFn(this.app, file);
		this.app.fileManager.processFrontMatter(file, processFn);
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
