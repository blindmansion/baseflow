export interface BaseflowSettings {
	basePath: string;
}

export const DEFAULT_SETTINGS: BaseflowSettings = {
	basePath: "Baseflow",
};

export type BaseflowJson = Record<string, Record<string, true>>;
