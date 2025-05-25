export interface BaseflowSettings {
	basePath: string;
}

export const DEFAULT_SETTINGS: BaseflowSettings = {
	basePath: "Baseflow",
};

export interface BaseflowNodeData {
	hasParent: boolean;
	childPaths: string[];
}

export type Baseflow = Record<string, BaseflowNodeData>;
