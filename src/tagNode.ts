import { App } from "obsidian";
import { BaseflowNode, BaseflowNodeType } from "./baseflowNode";
import { Column } from "./yamlUtil";

export class TagNode extends BaseflowNode {
	private tag: string;

	constructor(tag: string) {
		console.log("TagNode constructor", tag);
		super(BaseflowNodeType.TAG);
		this.tag = tag.replace("#", "");
	}

	log(): void {
		throw new Error("Method not implemented.");
	}
	getToPropertyName(): string {
		return `tag-${this.tag}.baseflow`;
	}
	getFilterString(): string {
		return `contains(property.tags, "${this.tag}")`;
	}
	getToColumn(): Column {
		return {
			property: this.getToPropertyName(),
			display: `Add tag: ${this.tag}`,
		};
	}
	getBasename(): string {
		return this.tag;
	}
	update(app: App): Promise<void> {
		// Tag nodes don't need to be updated
		return Promise.resolve();
	}
	getContent(): string {
		throw new Error("Method not implemented.");
	}
}
