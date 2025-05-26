export function uniquePush<T>(array: T[], item: T) {
	if (array.includes(item)) return;
	array.push(item);
}

export function getChildNamePropertiesFromPaths(
	childPaths: string[]
): string[] {
	const childNameProperties: string[] = [];

	for (const childPath of childPaths) {
		const childName = childPath.split("/").pop()?.split(".")[0];
		if (childName) {
			uniquePush(childNameProperties, childName);
		}
	}

	return childNameProperties;
}
