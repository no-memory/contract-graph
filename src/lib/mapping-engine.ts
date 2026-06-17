import type { MappingState, TargetLogic } from '../types'
import { getConnectedSources, defaultLogic } from '../types'

/**
 * Execute all mappings: walk each target field, gather connected source values,
 * apply the target's logic config, and write the result to output.
 */
export function executeMappings(state: MappingState, input: Record<string, unknown>): Record<string, unknown> {
  const output: Record<string, unknown> = {}

  // Collect all target paths from edges (each target that has at least one connection)
  const targetPaths = new Set(state.edges.map(e => e.targetPath))

  for (const targetPath of targetPaths) {
    const sources = getConnectedSources(state.edges, targetPath)
    const logic = state.logicConfigs[targetPath] ?? defaultLogic()
    const result = applyTargetLogic(logic, sources, input)
    setByPath(output, targetPath, result)
  }

  return output
}

function applyTargetLogic(
  logic: TargetLogic,
  sources: string[],
  data: Record<string, unknown>,
): unknown {
  const firstSrc = sources[0]
  const firstValue = firstSrc ? getByPath(data, firstSrc) : undefined

  // Build named input map for templates
  const namedInputs: Record<string, unknown> = {}
  for (const src of sources) {
    const name = src.split('.').pop() ?? src
    namedInputs[name] = getByPath(data, src)
  }

  switch (logic.type) {
    case 'identity':
      return firstValue

    case 'constant':
      return parseConstant(logic.value)

    case 'transform': {
      if (!firstSrc) return undefined
      const name = firstSrc.split('.').pop()!
      const fn = new Function(name, `return ${logic.expression}`)
      try { return fn(firstValue) } catch { return firstValue }
    }

    case 'operation': {
      // Build args object from connected sources, keyed by last segment name
      const args: Record<string, unknown> = {}
      for (const src of sources) {
        const name = src.split('.').pop() ?? src
        args[name] = getByPath(data, src)
      }
      // Replace ${name} placeholders
      return logic.expression.replace(/\$\{(\w+)\}/g, (_, key) =>
        String(args[key] ?? '')
      )
    }

    case 'condition': {
      if (!firstSrc) return undefined
      const name = firstSrc.split('.').pop()!
      const fn = new Function(name, `return !!(${logic.condition})`)
      const result = !!fn(firstValue)
      return applyTargetLogic(result ? logic.trueLogic : logic.falseLogic, sources, data)
    }

    case 'switch': {
      const val = String(firstValue ?? '')
      for (const c of logic.cases) {
        if (val === c.match) {
          return applyTargetLogic(c.logic, sources, data)
        }
      }
      return applyTargetLogic(logic.defaultLogic, sources, data)
    }

    case 'map': {
      if (!Array.isArray(firstValue)) return firstValue
      return firstValue.map(item => {
        // For map, each item becomes the "first source" value
        const wrappedData = { ...data }
        if (firstSrc) {
          const name = firstSrc.split('.').pop()!
          wrappedData[name] = item
          ;(wrappedData as Record<string, unknown>)[firstSrc] = item
        }
        return applyTargetLogic(logic.itemLogic, sources, wrappedData)
      })
    }
  }
}

function parseConstant(v: string): unknown {
  if (v === 'null') return null
  if (v === 'true') return true
  if (v === 'false') return false
  if (/^-?\d+(\.\d+)?$/.test(v)) return Number(v)
  return v
}

function getByPath(obj: Record<string, unknown>, path: string): unknown {
  const parts = path.split('.')
  let cur: unknown = obj
  for (const p of parts) {
    if (cur == null || typeof cur !== 'object') return undefined
    cur = (cur as Record<string, unknown>)[p]
  }
  return cur
}

function setByPath(obj: Record<string, unknown>, path: string, value: unknown) {
  const parts = path.split('.')
  let cur: Record<string, unknown> = obj
  for (let i = 0; i < parts.length - 1; i++) {
    if (!(parts[i] in cur) || typeof cur[parts[i]] !== 'object') {
      cur[parts[i]] = {}
    }
    cur = cur[parts[i]] as Record<string, unknown>
  }
  cur[parts[parts.length - 1]] = value
}
