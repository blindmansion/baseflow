import { App, parseYaml, TFile } from "obsidian";
import { BaseYaml, Column } from "./yamlUtil";

export class BaseHandle {
	private file: TFile;
	private children: Set<BaseHandle>;
	private parents: Set<BaseHandle>;
	private needsUpdate: boolean;

	constructor(file: TFile) {
		this.file = file;
		this.children = new Set();
		this.parents = new Set();
		this.needsUpdate = true;
	}

	async updateYaml(app: App) {
		if (!this.needsUpdate) {
			return;
		}
		this.needsUpdate = false;
		// TODO: Update yaml
		console.log("Updating yaml for", this.file.basename);
		const content = await app.vault.read(this.file);
		const yaml = parseYaml(content);

		if (this.parents.size > 0) {
			BaseYaml.addChildNodeFilter(yaml, this.getFilterString());
		}

		const childColumns: Column[] = Array.from(this.children).map(
			(child) => ({
				property: child.getToPropertyName(),
				display: `To ${child.file.basename}`,
			})
		);

		BaseYaml.setColumns(yaml, [
			...childColumns,
			{
				property: this.getEnteredPropertyName(),
				display: "Entered on",
			},
		]);

		BaseYaml.setSort(yaml, {
			column: `property.${this.getEnteredPropertyName()}`,
			direction: "ASC",
		});

		console.log("updated yaml", JSON.stringify(yaml, null, 2));
		await app.vault.modify(this.file, JSON.stringify(yaml, null, 2));
	}

	remove() {
		// Create copies to avoid mutation during iteration
		for (const child of Array.from(this.children)) {
			this.removeChild(child);
		}

		for (const parent of Array.from(this.parents)) {
			parent.removeChild(this);
		}

		this.needsUpdate = true;
	}

	getParents(): BaseHandle[] {
		return Array.from(this.parents); // Convert Set to array
	}

	getChildren(): BaseHandle[] {
		return Array.from(this.children); // Convert Set to array
	}

	addChild(child: BaseHandle) {
		// Avoid self-references (Set automatically handles duplicates)
		if (child === this) {
			return;
		}
		child.addParent(this);
		this.children.add(child);
		this.needsUpdate = true;
	}

	removeChild(child: BaseHandle) {
		child.removeParent(this);
		this.children.delete(child);
		this.needsUpdate = true;
	}

	private addParent(parent: BaseHandle) {
		// Avoid self-references (Set automatically handles duplicates)
		if (parent === this) {
			return;
		}
		this.parents.add(parent);
		this.needsUpdate = true;
	}

	private removeParent(parent: BaseHandle) {
		this.parents.delete(parent);
		this.needsUpdate = true;
	}

	getToPropertyName(): string {
		return `to-${this.file.basename}.baseflow`;
	}

	getEnteredPropertyName(): string {
		return `entered-${this.file.basename}.baseflow`;
	}

	getLink(sourcepath: string, app: App): string {
		return app.fileManager.generateMarkdownLink(this.file, sourcepath);
	}

	getBasename(): string | null {
		return this.file.basename;
	}

	getFile(): TFile {
		return this.file;
	}

	getPath(): string {
		return this.file.path;
	}

	getFilterString(): string {
		return `contains(property.baseflow, "[[${this.file.name}]]")`;
	}

	log() {
		let logString = this.file.basename;
		if (this.children.size > 0) {
			logString += `\n\tChildren: ${Array.from(this.children)
				.map((child) => child.file.basename)
				.join(", ")}`;
		}
		if (this.parents.size > 0) {
			logString += `\n\tParents: ${Array.from(this.parents)
				.map((parent) => parent.file.basename)
				.join(", ")}`;
		}
		console.log(logString);
	}
}
