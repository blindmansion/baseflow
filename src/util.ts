export function uniquePush<T>(array: T[], item: T) {
	if (array.includes(item)) return;
	array.push(item);
}
