import { App, TFolder } from "obsidian";
import { BaseflowNode, BaseflowNodeType } from "./baseflowNode";
import { Column } from "./yamlUtil";

export class FolderNode extends BaseflowNode {
	private folder: TFolder;

	constructor(folder: TFolder) {
		super(BaseflowNodeType.TAG);
		this.folder = folder;
	}

	log(): void {
		throw new Error("Method not implemented.");
	}
	getToPropertyName(): string {
		return `folder-${this.folder.path}.baseflow`;
	}
	getFilterString(): string {
		return `inFolder(file.file, "${this.folder.path}")`;
	}
	getToColumn(): Column {
		return {
			property: this.getToPropertyName(),
			display: `Move to: ${this.folder.path.split("/").pop()}`,
		};
	}
	getBasename(): string {
		return this.folder.path.split("/").pop() || "";
	}
	update(app: App): Promise<void> {
		// Folder nodes don't need to be updated
		return Promise.resolve();
	}
	getContent(): string {
		return this.folder.path;
	}
}
