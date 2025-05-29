import { App, parseYaml, TFile } from "obsidian";
import { BaseYaml, Column } from "./yamlUtil";

export class BaseHandle {
	private file: TFile;
	private children: Set<BaseHandle>;
	private parents: Set<BaseHandle>;
	private needsUpdate: boolean;
	private oldestFile: {
		file: TFile;
		enteredAt: number;
	} | null;

	constructor(file: TFile) {
		this.file = file;
		this.children = new Set();
		this.parents = new Set();
		this.needsUpdate = true;
		this.oldestFile = null;
	}

	async updateYaml(app: App) {
		if (!this.needsUpdate) {
			return;
		}
		this.needsUpdate = false;
		const content = await app.vault.read(this.file);

		let yaml = {};

		if (content != "") {
			yaml = parseYaml(content);
		}

		BaseYaml.clearFilters(yaml);
		if (this.parents.size > 0) {
			BaseYaml.addNonSourceNodeFilter(yaml, this.getFilterString());
		} else {
			BaseYaml.setSourceNodeFilters(
				yaml,
				this.getDescendants().map((child) => child.getFilterString())
			);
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

		if (this.parents.size > 0) {
			BaseYaml.setSort(yaml, {
				column: `property.${this.getEnteredPropertyName()}`,
				direction: "ASC",
			});
		}

		await app.vault.modify(this.file, JSON.stringify(yaml, null, 2));
	}

	remove() {
		for (const child of Array.from(this.children)) {
			this.removeChild(child);
		}

		for (const parent of Array.from(this.parents)) {
			parent.removeChild(this);
		}

		this.needsUpdate = true;
	}

	getParents(): BaseHandle[] {
		return Array.from(this.parents);
	}

	getChildren(): BaseHandle[] {
		return Array.from(this.children);
	}

	addChild(child: BaseHandle) {
		if (child === this) {
			return;
		}
		child.addParent(this);
		this.children.add(child);
		this.needsUpdate = true;
		this.descendantUpdateNeeded(new Set());
	}

	removeChild(child: BaseHandle) {
		child.removeParent(this);
		this.children.delete(child);
		this.needsUpdate = true;
		this.descendantUpdateNeeded(new Set());
	}

	descendantUpdateNeeded(processed: Set<BaseHandle>) {
		if (processed.has(this)) {
			return;
		}
		processed.add(this);

		for (const parent of this.parents) {
			parent.descendantUpdateNeeded(processed);
		}

		// Only source nodes need to update their yaml when their descendants change
		if (this.parents.size === 0) {
			this.needsUpdate = true;
		}
	}

	getDescendants(processed?: Set<BaseHandle>): BaseHandle[] {
		if (!processed) {
			processed = new Set();
		}

		if (processed.has(this)) {
			return [];
		}
		processed.add(this);

		const descendants = new Set<BaseHandle>();
		for (const child of this.children) {
			descendants.add(child);
			for (const descendant of child.getDescendants(processed)) {
				descendants.add(descendant);
			}
		}
		return Array.from(descendants);
	}

	private addParent(parent: BaseHandle) {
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

	setOldestFile(file: TFile, enteredAt: number) {
		console.log("setOldestFile", this.getBasename(), file.basename);
		this.oldestFile = {
			file,
			enteredAt,
		};
	}

	getToPropertyName(): string {
		return `to-${this.file.basename}.baseflow`;
	}

	getEnteredPropertyName(): string {
		return `entered-${this.file.basename}.baseflow`;
	}

	getLink(): string {
		// return app.fileManager.generateMarkdownLink(this.file, sourcepath);
		return `[[${this.file.name}]]`;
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
