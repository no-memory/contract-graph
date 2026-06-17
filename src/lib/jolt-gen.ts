import type { MappingState } from '../types'
import { getConnectedSources, defaultLogic } from '../types'

/**
 * Generate a complete Jolt spec from mapping state.
 *
 * Pipeline: shift → modify-overwrite-beta → default → remove
 *
 * - identity:    direct shift
 * - constant:    default
 * - transform:   shift-to-tmp → modify (mapped to Jolt expressions)
 * - operation:   shift each source to tmp → modify concat
 * - condition:   shift-to-tmp → modify (annotated; Jolt has no comparison ops)
 * - switch:      shift routing on exact value matches, wildcard for default
 * - map:         shift with [] wildcard
 */
export function generateJolt(state: MappingState): string {
  if (state.edges.length === 0) return '[]'

  const ops: JoltOp[] = []
  const identityShift: Record<string, unknown> = {}
  const tmpShift: Record<string, string> = {}
  const modifySpec: Record<string, string> = {}
  const defaultSpec: Record<string, unknown> = {}

  const targetPaths = new Set(state.edges.map(e => e.targetPath))
  let tc = 0

  for (const targetPath of targetPaths) {
    const sources = getConnectedSources(state.edges, targetPath)
    const logic = state.logicConfigs[targetPath] ?? defaultLogic()

    switch (logic.type) {
      case 'identity':
        for (const src of sources) identityShift[src] = targetPath
        break

      case 'constant':
        defaultSpec[targetPath] = parseConstant(logic.value)
        break

      case 'transform': {
        const tmp = `_t${tc++}`
        tmpShift[sources[0]] = tmp
        modifySpec[targetPath] = buildTransformExpr(logic.expression, tmp)
        break
      }

      case 'operation': {
        const tmps: Record<string, string> = {}
        for (const src of sources) {
          const tmp = `_t${tc++}`
          tmpShift[src] = tmp
          tmps[src.split('.').pop() ?? src] = tmp
        }
        modifySpec[targetPath] = buildOperationExpr(logic.expression, tmps)
        break
      }

      case 'condition': {
        const tmp = `_t${tc++}`
        tmpShift[sources[0]] = tmp
        modifySpec[`_comment_${targetPath}`] =
          `condition: ${logic.condition} (requires post-processing)`
        modifySpec[targetPath] = `=@(1,${tmp})`
        break
      }

      case 'switch': {
        // Jolt shift routing: match on exact values → route to target
        const routeSpec: Record<string, string> = {}
        for (const c of logic.cases) {
          if (c.match) routeSpec[c.match] = targetPath
        }
        // Wildcard default
        if (logic.defaultLogic.type === 'identity') {
          routeSpec['*'] = targetPath
        } else if (logic.defaultLogic.type === 'constant') {
          routeSpec['*'] = targetPath
          defaultSpec[targetPath] = parseConstant(logic.defaultLogic.value)
        } else {
          routeSpec['*'] = targetPath
        }
        identityShift[sources[0]] = routeSpec
        break
      }

      case 'map':
        tmpShift[`${sources[0]}[]`] = `${targetPath}[]`
        break
    }
  }

  const combinedShift: Record<string, unknown> = { ...identityShift, ...tmpShift }
  if (Object.keys(combinedShift).length > 0) {
    ops.push({ operation: 'shift', spec: combinedShift })
  }
  if (Object.keys(modifySpec).length > 0) {
    ops.push({ operation: 'modify-overwrite-beta', spec: modifySpec })
  }
  if (Object.keys(defaultSpec).length > 0) {
    ops.push({ operation: 'default', spec: defaultSpec })
  }
  // Remove tmp fields
  const tmpVals = Object.values(tmpShift)
  if (tmpVals.length > 0) {
    const rem: Record<string, string> = {}
    for (const t of tmpVals) rem[t] = ''
    ops.push({ operation: 'remove', spec: rem })
  }

  return JSON.stringify(ops, null, 2)
}

// ---- Jolt expression builders ----

function buildTransformExpr(expr: string, tmp: string): string {
  const ref = `@(1,${tmp})`
  const e = expr.trim()

  // Common JS → Jolt mappings
  const m = e.match(/^value\s*\*\s*([\d.]+)$/)
  if (m) return multiplyExpr(ref, m[1])

  if (/^value\s*\+\s*([\d.]+)$/.test(e))
    return `=intSum(${ref}, ${e.match(/[\d.]+$/)![0]})`
  if (/^value\s*\-\s*([\d.]+)$/.test(e))
    return `=intSubtract(${ref}, ${e.match(/[\d.]+$/)![0]})`
  if (/^value\s*\/\s*([\d.]+)$/.test(e))
    return `=divide(${ref}, ${e.match(/[\d.]+$/)![0]})`
  if (/^value\.toUpperCase\(\)$/.test(e)) return `=toUpper(${ref})`
  if (/^value\.toLowerCase\(\)$/.test(e)) return `=toLower(${ref})`
  if (/^value\.trim\(\)$/.test(e))         return `=trim(${ref})`
  if (/^value\.toString\(\)$/.test(e))     return `=toString(${ref})`
  if (/^parseInt\(value\)$/.test(e))       return `=toInteger(${ref})`
  if (/^parseFloat\(value\)$/.test(e))     return `=toDouble(${ref})`
  if (/^Math\.abs\(value\)$/.test(e))      return `=abs(${ref})`
  if (/^value\.length$/.test(e))           return `=size(${ref})`

  return `=@(1,${tmp})`
}

function multiplyExpr(ref: string, factor: string): string {
  const n = parseFloat(factor)
  if (n === 1) return `=${ref}`
  if (n === 0) return '=0'
  if (Number.isInteger(n) && n > 0 && n <= 20) {
    return `=intSum(${Array(n).fill(ref).join(', ')})`
  }
  return `=@(1,${ref})`
}

function buildOperationExpr(template: string, tmps: Record<string, string>): string {
  const refs: string[] = []
  const seps: string[] = []
  let rest = template

  while (rest.length > 0) {
    const m = rest.match(/\$\{(\w+)\}/)
    if (!m) { seps.push(rest); break }
    if (m.index! > 0) seps.push(rest.slice(0, m.index))
    refs.push(`@(1,${tmps[m[1]] ?? m[1]})`)
    rest = rest.slice(m.index! + m[0].length)
  }

  if (refs.length === 0) return '=' + template
  if (refs.length === 1) return `=${refs[0]}`

  const args: string[] = [refs[0]]
  for (let i = 0; i < seps.length && i < refs.length; i++) {
    if (seps[i]) args.push(`'${seps[i]}'`)
    if (refs[i + 1]) args.push(refs[i + 1])
  }
  return `=concat(${args.join(', ')})`
}

function parseConstant(v: string): unknown {
  if (v === 'null') return null
  if (v === 'true') return true
  if (v === 'false') return false
  if (/^-?\d+(\.\d+)?$/.test(v)) return Number(v)
  return v
}

interface JoltOp {
  operation: string
  spec: Record<string, unknown>
}
