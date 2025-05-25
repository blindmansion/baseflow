import { Plugin, TFile, parseYaml, stringifyYaml } from "obsidian";
import { createProcessFrontmatterFn } from "src/createProcessFrontmatterFn";
import { handleCanvasUpdate } from "src/handleCanvasUpdate";
import { BaseflowSettings, Baseflow, DEFAULT_SETTINGS } from "src/models";
import { rebuildVaultFlow } from "src/rebuildVaultFlow";
import { uniquePush } from "src/util";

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
					const changes = rebuildVaultFlow(this);
					await this.writeTemplateFile();
					console.log("changes", JSON.stringify(changes, null, 2));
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
			this.app.vault.on("delete", (file) => {
				if (!(file instanceof TFile)) return;
				if (file.extension !== "canvas") return;
				delete this.canvasFlows[file.path];
				const changes = rebuildVaultFlow(this);
				console.log("changes", JSON.stringify(changes, null, 2));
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

		const changes = rebuildVaultFlow(this);
		console.log("changes", JSON.stringify(changes, null, 2));

		for (const base of baseFiles) {
			await this.handleBaseUpdate(base);
		}

		for (const note of noteFiles) {
			this.handleNoteUpdate(note);
		}

		this.loaded = true;

		await this.writeTemplateFile();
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
			const childNames = value.childPaths.map(
				(path) => path.split("/").pop()?.split(".")[0]
			);
			if (childNames.length === 0) continue;
			if (childNames.length === 1) {
				content += `${stringifyYaml({
					[name]: false,
				})}\n`;
			} else {
				content += `${stringifyYaml({
					[name]: childNames,
				})}\n`;
			}
		}
		content += "---\n";
		return content;
	}

	handleNoteUpdate(file: TFile) {
		const processFn = createProcessFrontmatterFn(this.app, file);
		this.app.fileManager.processFrontMatter(file, processFn);
	}

	async handleBaseUpdate(file: TFile) {
		await this.ensureBaseFilter(file);
	}

	async ensureBaseFilter(file: TFile) {
		const content = await this.app.vault.read(file);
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

		console.log("after", JSON.stringify(data, null, 2));

		await this.app.vault.modify(file, stringifyYaml(data));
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
