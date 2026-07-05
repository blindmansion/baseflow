# Baseflow

An Obsidian plugin that turns a Canvas into a workflow for your notes.

The idea: draw a flowchart on a Canvas connecting Obsidian Base files, tags, and folders with arrows. Baseflow reads that graph and
wires up each Base so it only shows the notes currently at that stage, with a
checkbox column for each outgoing arrow. Tick a checkbox on a note and it moves
to the next stage, getting a link added, a tag applied, or moved to a folder.

Think of it as branching kanban: a state machine for notes, defined by drawing
arrows instead of writing config.

![Baseflow demo](demo.gif)

## How it works

- Each Canvas is parsed into a graph of nodes (`src/handleCanvasUpdate.ts`).
- Graphs from all canvases are merged into one vault-wide flow
  (`src/rebuildVaultFlow.ts`) and diffed against the previous state.
- The `Baseflow` class (`src/baseflow.ts`) keeps the node graph in memory and
  applies changes to it.
- Base files get their YAML rewritten — filters, columns, sorting — so each
  view reflects its place in the flow (`src/baseNode.ts`, `src/yamlUtil.ts`).
- When a note's `*.baseflow` property is toggled, the transition is applied
  (`src/createProcessFrontmatterFn.ts`).

Node types live in `src/`: `baseNode`, `tagNode`, `folderNode`, and
`viewportNode`.

## Building

```bash
npm install
npm run dev    # watch mode
npm run build  # type-check + production build
```

## Status

A working prototype. Some pieces are unfinished (viewport navigation),
and it hasn't been polished for general use.
