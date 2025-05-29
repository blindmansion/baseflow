import { Vault } from "obsidian";

export async function generateRandomFiles(vault: Vault, numFiles: number) {
	const randomFolder = vault.getAbstractFileByPath("random");
	if (randomFolder) {
		await vault.delete(randomFolder, true);
	}

	await vault.createFolder("random");

	for (let i = 0; i < numFiles; i++) {
		await vault.create(
			`random/${i}.md`,
			"Hello, world!\n\nThis is a random file."
		);
	}
}
