# JSON Schema Mapper

Web tool for mapping fields between two JSON schemas (or OpenAPI specs). Connect fields visually, add transformation logic, preview results, and export to Jolt or Mermaid.

## Features

- **Schema Input**: Paste JSON Schema or OpenAPI/Swagger specs on both sides
- **Visual Mapping**: Draw edges between source and target fields using React Flow
- **Custom Logic**: Per-edge logic — identity, constant, transform, condition (if/else), switch, operation (concat/compute), array map
- **Live Preview**: Execute mapping on sample data, auto-generate sample from schema
- **Mermaid Preview**: Render mapping as a Mermaid flowchart diagram
- **Export**: Copy Jolt spec or Mermaid text to clipboard

## Dev

```bash
bun install
bun run dev     # http://localhost:5173
bun run build   # production to dist/
```

## Mermaid Conventions

See [docs/conventions.md](docs/conventions.md) for how field mappings are expressed as Mermaid `flowchart` diagrams.

## Tech Stack

- React 19 + TypeScript
- Vite 6
- @xyflow/react (React Flow v12)
- Mermaid 11 (diagram rendering)
- No external state library — React state + callbacks
