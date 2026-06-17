// ---- Schema Tree (parsed from JSON Schema / OpenAPI) ----

export interface SchemaNode {
  path: string
  name: string
  type: SchemaType
  required: boolean
  description?: string
  enum?: string[]
  children: SchemaNode[]
  items?: SchemaNode
}

export type SchemaType = 'string' | 'number' | 'integer' | 'boolean' | 'object' | 'array' | 'null'

// ---- Mapping State ----

export interface MappingState {
  sourceSchema: SchemaNode | null
  targetSchema: SchemaNode | null
  edges: MappingEdge[]
  /** Logic config per target field. Key = target path. If absent, default = identity. */
  logicConfigs: Record<string, TargetLogic>
}

// ---- Graph Edge (pure connection, no logic) ----

export interface MappingEdge {
  id: string
  sourcePath: string
  targetPath: string
}

// ---- Per-target Logic ----

export type TargetLogic =
  | IdentityLogic
  | ConstantLogic
  | TransformLogic
  | ConditionLogic
  | SwitchLogic
  | OperationLogic
  | MapLogic

export interface IdentityLogic { type: 'identity' }
export interface ConstantLogic { type: 'constant'; value: string }

export interface TransformLogic {
  type: 'transform'
  expression: string   // JS expression, `$input` = the bound value
}

export interface ConditionLogic {
  type: 'condition'
  condition: string       // JS expression returning boolean, `$input` = bound value
  trueLogic: TargetLogic
  falseLogic: TargetLogic
}

export interface SwitchLogic {
  type: 'switch'
  cases: SwitchCase[]
  defaultLogic: TargetLogic
}

export interface SwitchCase {
  match: string
  logic: TargetLogic
}

export interface OperationLogic {
  type: 'operation'
  expression: string     // template like "${firstName} ${lastName}"
                         // variable names = source field names (last segment)
}

export interface MapLogic {
  type: 'map'
  itemLogic: TargetLogic
}

// ---- Helpers ----

/** Get the list of connected source paths for a target field */
export function getConnectedSources(edges: MappingEdge[], targetPath: string): string[] {
  return edges
    .filter(e => e.targetPath === targetPath)
    .map(e => e.sourcePath)
}

/** Default logic when nothing configured */
export function defaultLogic(): TargetLogic {
  return { type: 'identity' }
}
