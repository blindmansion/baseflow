import { App } from "obsidian";
import { BaseflowNode, BaseflowNodeType } from "./baseflowNode";
import { Column } from "./yamlUtil";

export class ViewportNode extends BaseflowNode {
	private nodeId: string;

	constructor(nodeId: string) {
		super(BaseflowNodeType.VIEWPORT);
		this.nodeId = nodeId;
	}

	log(): void {
		console.log("ViewportNode:", this.nodeId);
	}
	getToPropertyName(): string {
		return `view-${this.nodeId}.baseflow`;
	}
	getFilterString(): null {
		return null;
	}
	getToColumn(): Column {
		return {
			property: this.getToPropertyName(),
			display: `View`,
		};
	}
	getBasename(): string {
		return this.nodeId;
	}
	update(app: App): Promise<void> {
		// Viewport nodes don't need to be updated
		return Promise.resolve();
	}
	getContent(): string {
		return this.nodeId;
	}
}
