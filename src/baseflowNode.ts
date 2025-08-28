import { App } from "obsidian";
import { Column } from "./yamlUtil";

export enum BaseflowNodeType {
	BASE = "base",
	VIEWPORT = "viewport",
	TAG = "tag",
	FOLDER = "folder",
}

export abstract class BaseflowNode {
	type: BaseflowNodeType;
	children: Set<BaseflowNode>;
	parents: Set<BaseflowNode>;
	needsUpdate: boolean;

	constructor(type: BaseflowNodeType) {
		this.type = type;
		this.children = new Set();
		this.parents = new Set();
		this.needsUpdate = true;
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

	getParents(): BaseflowNode[] {
		return Array.from(this.parents);
	}

	getChildren(): BaseflowNode[] {
		return Array.from(this.children);
	}

	addChild(child: BaseflowNode) {
		if (child === this) {
			return;
		}
		child.addParent(this);
		this.children.add(child);
		this.needsUpdate = true;
		this.descendantUpdateNeeded(new Set());
	}

	removeChild(child: BaseflowNode) {
		child.removeParent(this);
		this.children.delete(child);
		this.needsUpdate = true;
		this.descendantUpdateNeeded(new Set());
	}

	descendantUpdateNeeded(processed: Set<BaseflowNode>) {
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

	getDescendants(processed?: Set<BaseflowNode>): BaseflowNode[] {
		if (!processed) {
			processed = new Set();
		}

		if (processed.has(this)) {
			return [];
		}
		processed.add(this);

		const descendants = new Set<BaseflowNode>();
		for (const child of this.children) {
			descendants.add(child);
			for (const descendant of child.getDescendants(processed)) {
				descendants.add(descendant);
			}
		}
		return Array.from(descendants);
	}

	private addParent(parent: BaseflowNode) {
		if (parent === this) {
			return;
		}
		this.parents.add(parent);
		this.needsUpdate = true;
	}

	private removeParent(parent: BaseflowNode) {
		this.parents.delete(parent);
		this.needsUpdate = true;
	}

	abstract log(): void;
	abstract getToPropertyName(): string;
	abstract getFilterString(): string | null;
	abstract getToColumn(): Column;
	abstract getBasename(): string;
	abstract update(app: App): Promise<void>;
	abstract getContent(): string;
}
