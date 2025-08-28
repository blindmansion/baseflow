import { IChange } from "json-diff-ts";
import { App, TFile, TFolder } from "obsidian";
import { BaseflowNode } from "./baseflowNode";
import { BaseNode } from "./baseNode";
import { TagNode } from "./tagNode";
import { FolderNode } from "./folderNode";
import { ViewportNode } from "./viewportNode";

export enum BaseHandleIdentifierType {
	PATH = "path",
	ENTERED_PROPERTY = "enteredProperty",
	TO_PROPERTY = "toProperty",
	BASENAME = "basename",
	FILENAME = "filename",
}

export class Baseflow {
	// Path -> BaseHandle
	private nodes: Map<string, BaseflowNode>;
	private app: App;

	constructor(app: App) {
		this.app = app;
		this.nodes = new Map();
	}

	addNode(content: string): BaseflowNode | null {
		let node = this.nodes.get(content);
		if (node) {
			return node;
		}

		if (content.endsWith(".base")) {
			const file = this.app.vault.getFileByPath(content);
			if (!file) {
				throw new Error(`File not found: ${content}`);
			}
			node = new BaseNode(file);
		} else if (content.startsWith("#")) {
			node = new TagNode(content);
		} else if (content.startsWith("/")) {
			// Remove the leading /
			const folder = this.app.vault.getAbstractFileByPath(
				content.replace(/^\//, "")
			);
			if (!folder) {
				return null;
			}
			if (folder instanceof TFile) {
				return null;
			}
			node = new FolderNode(folder as TFolder);
		} else {
			// Viewport node
			node = new ViewportNode(content);
		}

		this.nodes.set(content, node);
		return node;
	}

	private getNodeFromContent(content: string): BaseflowNode | undefined {
		return this.nodes.get(content);
	}

	getNodeFromIdentifier(
		identifier: string,
		identifierType: BaseHandleIdentifierType,
		sourcepath?: string
	): BaseflowNode | undefined {
		switch (identifierType) {
			case BaseHandleIdentifierType.PATH:
				return this.getNodeFromContent(identifier);
			case BaseHandleIdentifierType.ENTERED_PROPERTY: {
				if (!sourcepath) {
					throw new Error(
						`Sourcepath is required for entered property`
					);
				}
				return this.getNodeFromContent(
					this.getPathFromEnteredProperty(identifier, sourcepath)
				);
			}
			case BaseHandleIdentifierType.TO_PROPERTY:
				if (!sourcepath) {
					throw new Error(`Sourcepath is required for to property`);
				}
				if (identifier.startsWith("tag-")) {
					return this.getNodeFromContent(
						`#${identifier
							.replace("tag-", "")
							.replace(".baseflow", "")}`
					);
				} else if (identifier.startsWith("folder-")) {
					return this.getNodeFromContent(
						`/${identifier
							.replace("folder-", "")
							.replace(".baseflow", "")}`
					);
				} else if (identifier.startsWith("view-")) {
					return this.getNodeFromContent(
						identifier.replace("view-", "").replace(".baseflow", "")
					);
				}
				return this.getNodeFromContent(
					this.getPathFromToProperty(identifier, sourcepath)
				);
			case BaseHandleIdentifierType.BASENAME:
				if (!sourcepath) {
					throw new Error(`Sourcepath is required for basename`);
				}
				return this.getNodeFromContent(
					this.getPathFromBasename(identifier, sourcepath)
				);
			case BaseHandleIdentifierType.FILENAME:
				if (!sourcepath) {
					throw new Error(`Sourcepath is required for filename`);
				}
				return this.getNodeFromContent(
					this.getPathFromFilename(identifier, sourcepath)
				);
			default:
				throw new Error(`Unknown identifier type: ${identifierType}`);
		}
	}

	getAllNodes(): BaseflowNode[] {
		return Array.from(this.nodes.values());
	}

	async applyChanges(changeSet: IChange[]) {
		const nodesToDelete: Set<BaseflowNode> = new Set();

		for (const change of changeSet) {
			switch (change.type) {
				case "ADD": {
					const newNode = this.addNode(change.key);
					if (!newNode) {
						continue;
					}
					const childContents = change.value as Record<string, true>;
					for (const childContent of Object.keys(childContents)) {
						const childNode = this.addNode(childContent);
						if (childNode) {
							newNode.addChild(childNode);
						}
					}
					break;
				}
				case "REMOVE": {
					const node = this.nodes.get(change.key);
					if (node) {
						node.remove();
						nodesToDelete.add(node);
					}
					break;
				}
				case "UPDATE": {
					if (!change.changes) {
						throw new Error(`No changes found for ${change.key}`);
					}
					const node = this.nodes.get(change.key);
					if (!node) {
						throw new Error(`Node not found for ${change.key}`);
					}
					for (const childChange of change.changes) {
						if (childChange.type === "ADD") {
							const childNode = this.addNode(childChange.key);
							if (childNode) {
								node.addChild(childNode);
							}
						} else if (childChange.type === "REMOVE") {
							const childNode = this.nodes.get(childChange.key);
							if (childNode) {
								node.removeChild(childNode);
							}
						} else {
							throw new Error(
								`Unknown change type: ${childChange.type}`
							);
						}
					}
					break;
				}
			}
		}

		await Promise.all(
			this.getAllNodes().map((node) => node.update(this.app))
		);

		for (const node of nodesToDelete) {
			this.nodes.delete(node.getContent());
		}
	}

	log() {
		for (const node of this.getAllNodes()) {
			node.log();
		}
	}

	private getPathFromFilename(filename: string, sourcepath: string): string {
		const file = this.app.metadataCache.getFirstLinkpathDest(
			filename,
			sourcepath
		);
		if (!file) {
			throw new Error(`File not found: ${filename}`);
		}
		return file.path;
	}

	private getPathFromBasename(basename: string, sourcepath: string): string {
		return this.getPathFromFilename(`${basename}.base`, sourcepath);
	}

	private getPathFromEnteredProperty(
		enteredProperty: string,
		sourcepath: string
	): string {
		const basename = enteredProperty
			.replace("entered-", "")
			.replace(".baseflow", "");
		return this.getPathFromBasename(basename, sourcepath);
	}

	private getPathFromToProperty(
		toProperty: string,
		sourcepath: string
	): string {
		const basename = toProperty
			.replace("base-", "")
			.replace(".baseflow", "");
		return this.getPathFromBasename(basename, sourcepath);
	}
}
