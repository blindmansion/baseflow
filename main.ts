import { Plugin, TFile } from "obsidian";
import { Baseflow } from "src/baseflow";
import { BaseNode } from "src/baseNode";
import { processFrontmatterFn } from "src/createProcessFrontmatterFn";
import { generateRandomFiles } from "src/generateRandomFiles";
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
			this.app.metadataCache.on("changed", async (file, data, cache) => {
				await this.handleNoteUpdate(file);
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
					await this.updateBaseflow();
				}
			})
		);

		this.registerEvent(
			this.app.vault.on("delete", async (file) => {
				if (!(file instanceof TFile)) return;
				if (file.extension !== "canvas") return;
				delete this.canvasFlows[file.path];

				await this.updateBaseflow();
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

					await this.updateBaseflow();
				}
			})
		);

		this.addCommand({
			id: "clear-all-baseflow-properties",
			name: "Clear all baseflow properties",
			callback: () => {
				// For all markdown files, clear all baseflow properties
				for (const file of this.app.vault.getMarkdownFiles()) {
					// Skip the template file
					if (file.path === this.templateFilePath) continue;

					this.app.fileManager.processFrontMatter(
						file,
						(frontmatter) => {
							// For all keys
							for (const key in frontmatter) {
								if (
									key.endsWith(".baseflow") ||
									key === "baseflow"
								) {
									delete frontmatter[key];
								}
							}
						}
					);
				}
			},
		});

		this.addCommand({
			id: "clear-all-bases",
			name: "Clear all bases",
			callback: async () => {
				// For all base files, set their content to empty
				for (const file of this.app.vault.getFiles()) {
					if (!(file instanceof TFile)) continue;
					if (file.extension !== "base") continue;
					await this.app.vault.modify(file, "");
				}
			},
		});

		this.addCommand({
			id: "generate-random-files",
			name: "Generate random files",
			callback: async () => {
				await generateRandomFiles(this.app.vault, 1000);
			},
		});

		this.addCommand({
			id: "test-all-file-sweep",
			name: "Test all file sweep",
			callback: async () => {
				const start = performance.now();
				for (const file of this.app.vault.getFiles()) {
					if (!(file instanceof TFile)) continue;
					if (file.extension !== "md") continue;
					const cache = this.app.metadataCache.getFileCache(file);
					if (!cache) console.log("no cache");
					if (cache?.frontmatter) {
						for (const key in cache.frontmatter) {
							if (
								key.endsWith(".baseflow") ||
								key === "baseflow"
							) {
								console.log(key, cache.frontmatter[key]);
							}
						}
					} else {
						console.log("no frontmatter");
					}
				}
				const end = performance.now();
				console.log(`Time taken: ${end - start}ms`);
			},
		});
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

		await this.updateBaseflow();

		for (const note of noteFiles) {
			await this.handleNoteUpdate(note);
		}

		this.loaded = true;
	}

	async updateBaseflow() {
		const { json, changes } = await rebuildVaultFlow(
			this.vaultFlowJson,
			this.canvasFlows
		);

		this.vaultFlowJson = json;
		await this.baseflow.applyChanges(changes);

		await this.updateTemplateFile();
	}

	async updateTemplateFile() {
		console.log("Updating template file");
		let file = this.app.vault.getFileByPath(this.templateFilePath);

		if (!file) {
			file = await this.app.vault.create(this.templateFilePath, "");
		}

		await this.app.fileManager.processFrontMatter(file, (frontmatter) => {
			// Delete all keys from the frontmatter
			for (const key in frontmatter) {
				delete frontmatter[key];
			}

			// For each handle in the baseflow, add the to and entered properties to the frontmatter
			for (const node of this.baseflow.getAllNodes()) {
				frontmatter[node.getToPropertyName()] = false;

				if (node instanceof BaseNode) {
					frontmatter[node.getEnteredPropertyName()] =
						new Date().toISOString();
				}
			}
		});
	}

	async handleNoteUpdate(file: TFile) {
		let asyncAction: {
			type: "move" | "view";
			data: string;
		} | null = null;

		await this.app.fileManager.processFrontMatter(file, (frontmatter) => {
			asyncAction = processFrontmatterFn(
				this.app,
				frontmatter,
				this.baseflow,
				file
			);
		});

		if (asyncAction !== null) {
			const action = asyncAction as {
				type: "move" | "view";
				data: string;
			};
			if (action.type === "move") {
				await this.app.fileManager.renameFile(
					file,
					`${action.data}/${file.name}`
				);
			} else if (action.type === "view") {
				await this.updateViewport(action.data, file);
			}
		}
	}

	async updateViewport(data: string, file: TFile) {
		console.log("Updating viewport", data, file);
		const [canvasPath, nodeId] = data.split("#");
		const canvas = this.app.vault.getFileByPath(canvasPath);
		if (!canvas) {
			console.log("Canvas not found", canvasPath);
			return;
		}
		// const;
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
