# Mermaid Mapping Conventions

JSON schema field mapping expressed as Mermaid `flowchart` diagrams.

## Node Shapes

| Shape | Mermaid | Semantic |
|---|---|---|
| Default rectangle | `src.age` | Source or target field (path relative to schema root) |
| Diamond | `check{condition}` | Conditional branch |
| Rounded rectangle | `op("expression")` | Operation / expression node (concat, map, compute) |
| Square bracket | `val["literal"]` | Constant / literal / default value |

## Edge Styles

| Style | Mermaid | Semantic |
|---|---|---|
| Solid line | `A --> B` | Required mapping |
| Dotted line | `A -.-> B` | Optional / nullable mapping |

## Patterns

### 1. Direct Mapping

```mermaid
flowchart LR
    src.name --> tgt.fullName
```

Source field maps directly to target field, no transformation.

### 2. Conditional (if/else)

```mermaid
flowchart LR
    src.age --> check{age > 0?}
    check -->|yes| tgt.ageYears
    check -->|no| def0["0"] --> tgt.ageYears
```

Condition label on diamond; `|yes|` / `|no|` edge labels; fallback via `["value"]` constant node.

### 3. Switch / Multi-way Branch

```mermaid
flowchart LR
    src.type --> sw{type?}
    sw -->|"A"| tgt.catA
    sw -->|"B"| tgt.catB
    sw -->|"default"| tgt.other
```

### 4. Simple Transformation

```mermaid
flowchart LR
    src.price -->|"× 100"| tgt.priceCents
    src.date -->|"new Date → ISO"| tgt.createdAt
```

Simple transform as edge label. Complex transforms use an operation node.

### 5. Operation Node (concat, compute)

```mermaid
flowchart LR
    src.first --> op("${first} ${last}")
    src.last --> op
    op --> tgt.displayName
```

Multiple inputs feed into an operation node, result feeds target.

### 6. Optional / Default Value

```mermaid
flowchart LR
    src.email -.-> tgt.contactEmail
```

Optional edge. If combined with conditional:

```mermaid
flowchart LR
    src.email --> nll{not null?}
    nll -->|yes| tgt.contactEmail
    nll -->|no| fb["noreply@acme.com"] --> tgt.contactEmail
```

### 7. Array Map

```mermaid
flowchart LR
    src.items["items[]"] -->|"map"| fn("item → {…}")
    fn --> tgt.results["results[]"]
```

## Naming Convention

- **Source fields**: prefix `src.`, path segments joined by `.`
- **Target fields**: prefix `tgt.`, path segments joined by `.`
- **Array markers**: `[]` suffix on node text
- **Condition labels**: concise boolean expression in edge label or diamond text
- **Operation labels**: inline expression using `${field}` for field references
