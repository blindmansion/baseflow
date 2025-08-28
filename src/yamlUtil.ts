export type Column = {
	property: string;
	display: string;
};

export type Sort = {
	column: string;
	direction: "ASC" | "DESC";
};

const TEMPLATE_FILE_FILTER = 'file.fullname == "Baseflow Template.md"';
const NON_MARKDOWN_FILTER = 'file.ext != "md"';

export const BaseYaml = {
	clearFilters: (yaml: any) => {
		if (!yaml.filters) {
			return;
		}

		if (!yaml.filters.and) {
			return;
		}

		yaml.filters.and = yaml.filters.and.filter((filter: any) => {
			if (typeof filter === "object" && filter.not) {
				const matchesBlockedInner = filter.not.find(
					(notFilter: any) => {
						if (typeof notFilter !== "string") {
							return false;
						}
						const trimmed = notFilter.trim();
						return (
							trimmed.startsWith("baseflow.contains(link(") ||
							trimmed === TEMPLATE_FILE_FILTER ||
							trimmed === NON_MARKDOWN_FILTER
						);
					}
				);
				if (matchesBlockedInner) {
					return false;
				}
			} else if (typeof filter === "string") {
				const trimmed = filter.trim();
				if (
					trimmed.startsWith("baseflow.contains(link(") ||
					trimmed === TEMPLATE_FILE_FILTER ||
					trimmed === NON_MARKDOWN_FILTER
				) {
					return false;
				}
			}

			return true;
		});
	},
	addNonSourceNodeFilter: (yaml: any, filter: string) => {
		if (!yaml.filters) {
			yaml.filters = {};
		}

		if (!yaml.filters.and) {
			yaml.filters.and = [];
		}

		let andFilters = yaml.filters.and as Array<any>;

		andFilters = andFilters.filter((entry: any) => {
			if (typeof entry === "object" && entry.not) {
				// Remove any NOT group that targets baseflow link filters or the template filter
				return !entry.not.some((nf: any) => {
					if (typeof nf !== "string") {
						return false;
					}
					const trimmed = nf.trim();
					return (
						trimmed.startsWith("baseflow.contains(link(") ||
						trimmed === TEMPLATE_FILE_FILTER ||
						trimmed === NON_MARKDOWN_FILTER
					);
				});
			}
			if (typeof entry === "string") {
				const trimmed = entry.trim();
				return !(
					trimmed.startsWith("baseflow.contains(link(") ||
					trimmed === TEMPLATE_FILE_FILTER ||
					trimmed === NON_MARKDOWN_FILTER
				);
			}
			return true;
		}) as Array<any>;

		andFilters.push(filter);
		// Also exclude the template file and non-markdown files
		andFilters.push({ not: [TEMPLATE_FILE_FILTER, NON_MARKDOWN_FILTER] });

		yaml.filters.and = andFilters;
	},
	setSourceNodeFilters: (yaml: any, filters: string[]) => {
		if (!yaml.filters) {
			yaml.filters = {};
		}

		if (!yaml.filters.and) {
			yaml.filters.and = [];
		}

		// Get the "not" filters within the and array
		const notFilters = yaml.filters.and.filter((filter: any) => filter.not);

		// For each not filter
		for (const notFilter of notFilters) {
			// For each element of the not filter
			for (const inner of notFilter.not) {
				if (
					typeof inner === "string" &&
					(inner.includes("baseflow.contains(link(") ||
						inner.trim() === TEMPLATE_FILE_FILTER ||
						inner.trim() === NON_MARKDOWN_FILTER)
				) {
					yaml.filters.and = yaml.filters.and.filter(
						(filter: any) => filter !== notFilter
					);
					break;
				}
			}
		}

		// Create a new not filter
		const newNotFilter = {
			not: [...filters, TEMPLATE_FILE_FILTER, NON_MARKDOWN_FILTER],
		};

		// Add the new not filter to the and array
		yaml.filters.and.push(newNotFilter);
	},
	setColumns: (yaml: any, columns: Column[]) => {
		// Column order
		if (!yaml.views) {
			yaml.views = [];
		}

		if (!yaml.views[0]) {
			yaml.views[0] = {
				name: "Table",
				type: "table",
			};
		}

		if (!yaml.views[0].order) {
			yaml.views[0].order = ["file.name"];
		}

		// Remove all columns ending with ".baseflow"
		yaml.views[0].order = yaml.views[0].order.filter(
			(column: any) => !column.endsWith(".baseflow")
		);

		// Ensure uniqueness of resulting order array
		yaml.views[0].order = [
			...new Set(
				yaml.views[0].order.concat(columns.map((c) => c.property))
			),
		];

		// Display names
		if (!yaml.display) {
			yaml.display = {};
		}

		// Remove all entries with keys ending with ".baseflow"
		yaml.display = Object.fromEntries(
			Object.entries(yaml.display).filter(
				([key]) => !key.endsWith(".baseflow")
			)
		);

		// Add new entries
		for (const column of columns) {
			yaml.display[`${column.property}`] = column.display;
		}
	},
	setSort: (yaml: any, sort: Sort) => {
		if (!yaml.views) {
			yaml.views = [];
		}

		if (!yaml.views[0]) {
			yaml.views[0] = {};
		}

		if (!yaml.views[0].sort) {
			yaml.views[0].sort = [];
		}

		yaml.views[0].sort = [sort];
	},
};
