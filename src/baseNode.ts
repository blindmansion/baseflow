import { App, parseYaml, TFile } from "obsidian";
import { BaseflowNode, BaseflowNodeType } from "./baseflowNode";
import { BaseYaml, Column } from "./yamlUtil";

export class BaseNode extends BaseflowNode {
	private file: TFile;

	constructor(file: TFile) {
		super(BaseflowNodeType.BASE);
		this.file = file;
	}

	async update(app: App) {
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
				this.getDescendants()
					.map((child) => child.getFilterString())
					.filter((filter) => filter !== null) as string[]
			);
		}

		const childColumns: Column[] = Array.from(this.children).map((child) =>
			child.getToColumn()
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
				column: `${this.getEnteredPropertyName()}`,
				direction: "ASC",
			});
		}

		await app.vault.modify(this.file, JSON.stringify(yaml, null, 2));
	}

	getToPropertyName(): string {
		return `base-${this.file.basename}.baseflow`;
	}

	getToColumn(): Column {
		return {
			property: this.getToPropertyName(),
			display: `To ${this.file.basename}`,
		};
	}

	getEnteredPropertyName(): string {
		return `entered-${this.file.basename}.baseflow`;
	}

	getLink(): string {
		// return app.fileManager.generateMarkdownLink(this.file, sourcepath);
		return `[[${this.file.name}]]`;
	}

	getBasename(): string {
		return this.file.basename;
	}

	getFile(): TFile {
		return this.file;
	}

	getPath(): string {
		return this.file.path;
	}

	getContent(): string {
		return this.file.path;
	}

	getFilterString(): string {
		return `baseflow.contains(link("${this.file.name}"))`;
	}

	log() {
		let logString = this.file.basename;
		if (this.children.size > 0) {
			logString += `\n\tChildren: ${Array.from(this.children)
				.map((child) => child.getBasename())
				.join(", ")}`;
		}
		if (this.parents.size > 0) {
			logString += `\n\tParents: ${Array.from(this.parents)
				.map((parent) => parent.getBasename())
				.join(", ")}`;
		}
		console.log(logString);
	}
}
