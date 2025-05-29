import { IChange } from "json-diff-ts";
import { BaseHandle } from "./baseHandle";
import { App, TFile } from "obsidian";

export enum BaseHandleIdentifierType {
	PATH = "path",
	ENTERED_PROPERTY = "enteredProperty",
	TO_PROPERTY = "toProperty",
	BASENAME = "basename",
	FILENAME = "filename",
}

export class Baseflow {
	// Path -> BaseHandle
	private handles: Map<string, BaseHandle>;
	private app: App;

	constructor(app: App) {
		this.app = app;
		this.handles = new Map();
	}

	addBase(path: string): BaseHandle {
		let handle = this.handles.get(path);
		if (handle) {
			return handle;
		}
		const file = this.app.vault.getFileByPath(path);
		if (!file) {
			throw new Error(`File not found: ${path}`);
		}
		handle = new BaseHandle(file);
		this.handles.set(path, handle);
		return handle;
	}

	private getHandleFromPath(path: string): BaseHandle | undefined {
		return this.handles.get(path);
	}

	getHandleFromIdentifier(
		identifier: string,
		identifierType: BaseHandleIdentifierType,
		sourcepath?: string
	): BaseHandle | undefined {
		switch (identifierType) {
			case BaseHandleIdentifierType.PATH:
				return this.getHandleFromPath(identifier);
			case BaseHandleIdentifierType.ENTERED_PROPERTY: {
				if (!sourcepath) {
					throw new Error(
						`Sourcepath is required for entered property`
					);
				}
				return this.getHandleFromPath(
					this.getPathFromEnteredProperty(identifier, sourcepath)
				);
			}
			case BaseHandleIdentifierType.TO_PROPERTY:
				if (!sourcepath) {
					throw new Error(`Sourcepath is required for to property`);
				}
				return this.getHandleFromPath(
					this.getPathFromToProperty(identifier, sourcepath)
				);
			case BaseHandleIdentifierType.BASENAME:
				if (!sourcepath) {
					throw new Error(`Sourcepath is required for basename`);
				}
				return this.getHandleFromPath(
					this.getPathFromBasename(identifier, sourcepath)
				);
			case BaseHandleIdentifierType.FILENAME:
				if (!sourcepath) {
					throw new Error(`Sourcepath is required for filename`);
				}
				return this.getHandleFromPath(
					this.getPathFromFilename(identifier, sourcepath)
				);
			default:
				throw new Error(`Unknown identifier type: ${identifierType}`);
		}
	}

	getAllHandles(): BaseHandle[] {
		return Array.from(this.handles.values());
	}

	async applyChanges(changeSet: IChange[]) {
		const handlesToDelete: Set<BaseHandle> = new Set();

		for (const change of changeSet) {
			switch (change.type) {
				case "ADD": {
					const newHandle = this.addBase(change.key);
					const childPaths = change.value as Record<string, true>;
					for (const childPath of Object.keys(childPaths)) {
						const childHandle = this.addBase(childPath);
						newHandle.addChild(childHandle);
					}
					break;
				}
				case "REMOVE": {
					const handle = this.handles.get(change.key);
					if (handle) {
						handle.remove();
						handlesToDelete.add(handle);
					}
					break;
				}
				case "UPDATE": {
					if (!change.changes) {
						throw new Error(`No changes found for ${change.key}`);
					}
					const handle = this.getHandleFromPath(change.key);
					if (!handle) {
						throw new Error(`Handle not found for ${change.key}`);
					}
					for (const childChange of change.changes) {
						if (childChange.type === "ADD") {
							const childHandle = this.addBase(childChange.key);
							handle.addChild(childHandle);
						} else if (childChange.type === "REMOVE") {
							const childHandle = this.handles.get(
								childChange.key
							);
							if (childHandle) {
								handle.removeChild(childHandle);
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
			this.getAllHandles().map((handle) => handle.updateYaml(this.app))
		);

		for (const handle of handlesToDelete) {
			this.handles.delete(handle.getPath());
		}
	}

	updateOldestFiles(basesToUpdate: BaseHandle[]) {
		const oldest: Map<
			string,
			{
				handle: BaseHandle;
				file: TFile | null;
				enteredAt: number;
			}
		> = new Map();

		for (const handle of basesToUpdate) {
			oldest.set(handle.getLink(), {
				handle,
				file: null,
				enteredAt: Date.now(),
			});
		}

		for (const file of this.app.vault.getMarkdownFiles()) {
			const cache = this.app.metadataCache.getFileCache(file);
			if (!cache) {
				continue;
			}

			const frontmatter = cache.frontmatter;
			if (!frontmatter) {
				continue;
			}

			const baseflow = frontmatter["baseflow"] as string[];
			if (!baseflow) {
				continue;
			}

			for (const link of baseflow) {
				const oldestEntry = oldest.get(link);
				if (oldestEntry) {
					const enteredAt = frontmatter[
						oldestEntry.handle.getEnteredPropertyName()
					] as string;
					const enteredAtNumber = Date.parse(enteredAt);
					if (enteredAtNumber < oldestEntry.enteredAt) {
						oldest.set(link, {
							handle: oldestEntry.handle,
							file,
							enteredAt: enteredAtNumber,
						});
					}
				}
			}
		}

		for (const [link, oldestEntry] of oldest) {
			if (oldestEntry.file) {
				oldestEntry.handle.setOldestFile(
					oldestEntry.file,
					oldestEntry.enteredAt
				);
			}
		}
	}

	log() {
		for (const handle of this.getAllHandles()) {
			handle.log();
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
		const basename = toProperty.replace("to-", "").replace(".baseflow", "");
		return this.getPathFromBasename(basename, sourcepath);
	}
}
