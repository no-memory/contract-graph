import type { SchemaNode, SchemaType } from '../types'

/**
 * Parse a JSON Schema into a flat-ish tree of SchemaNode.
 * Handles nested objects and arrays via children/items recursion.
 */
export function parseJsonSchema(raw: object, parentPath = ''): SchemaNode[] {
  if (!raw || typeof raw !== 'object') return []

  const schema = raw as Record<string, unknown>
  const type = schema.type as string | undefined
  const properties = schema.properties as Record<string, unknown> | undefined
  const required = (schema.required as string[]) ?? []
  const items = schema.items as Record<string, unknown> | undefined

  if (type === 'object' && properties) {
    const nodes: SchemaNode[] = []
    for (const [key, propSchema] of Object.entries(properties)) {
      const propPath = parentPath ? `${parentPath}.${key}` : key
      const prop = propSchema as Record<string, unknown>
      const propType = (prop.type as SchemaType) ?? inferType(prop)
      nodes.push({
        path: propPath,
        name: key,
        type: propType,
        required: required.includes(key),
        description: prop.description as string | undefined,
        enum: prop.enum as string[] | undefined,
        children: propType === 'object'
          ? parseJsonSchema(prop, propPath)
          : [],
        items: propType === 'array' && prop.items
          ? makeItemNode(`${propPath}[]`, prop.items as Record<string, unknown>)
          : undefined,
      })
    }
    return nodes
  }

  return []
}

function makeItemNode(parentPath: string, itemSchema: Record<string, unknown>): SchemaNode {
  const type = (itemSchema.type as SchemaType) ?? inferType(itemSchema)
  return {
    path: parentPath,
    name: '[]',
    type,
    required: false,
    description: itemSchema.description as string | undefined,
    children: [],
    items: undefined,
  }
}

function inferType(prop: Record<string, unknown>): SchemaType {
  if (prop.properties) return 'object'
  if (prop.items) return 'array'
  if (prop.enum) return 'string'
  return 'string'
}

/**
 * Flatten a SchemaNode tree into a breadth-first ordered list.
 */
export function flattenSchema(nodes: SchemaNode[]): SchemaNode[] {
  const result: SchemaNode[] = []
  const queue = [...nodes]
  while (queue.length > 0) {
    const node = queue.shift()!
    result.push(node)
    queue.push(...node.children)
  }
  return result
}
