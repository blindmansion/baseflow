export type Column = {
	property: string;
	display: string;
};

export type Sort = {
	column: string;
	direction: "ASC" | "DESC";
};

export const BaseYaml = {
	clearFilters: (yaml: any) => {
		if (!yaml.filters) {
			return;
		}

		if (!yaml.filters.and) {
			return;
		}

		yaml.filters.and = yaml.filters.and.filter((filter: any) => {
			if (
				typeof filter === "object" &&
				filter.not &&
				filter.not.find((notFilter: any) =>
					notFilter.startsWith("contains(property.baseflow,")
				)
			) {
				return false;
			} else if (
				typeof filter === "string" &&
				filter.startsWith("contains(property.baseflow,")
			) {
				return false;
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

		andFilters = andFilters.filter((filterString: any) => {
			if (typeof filterString !== "string") {
				return true;
			}

			return !filterString.startsWith("contains(property.baseflow,");
		}) as Array<any>;

		andFilters.push(filter);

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
			for (const filter of notFilter.not) {
				if (filter.includes("contains(property.baseflow,")) {
					yaml.filters.and = yaml.filters.and.filter(
						(filter: any) => filter !== notFilter
					);
				}
			}
		}

		// Create a new not filter
		const newNotFilter = {
			not: filters,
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
			yaml.display[`property.${column.property}`] = column.display;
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
