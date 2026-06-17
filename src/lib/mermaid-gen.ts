import type { MappingEdge, TargetLogic, MappingState } from '../types'
import { getConnectedSources, defaultLogic } from '../types'

/**
 * Build a Mermaid flowchart from the mapping state.
 * Each target that has connected sources gets a subgraph showing
 * sources → logic → target.
 */
export function buildMermaidGraph(state: MappingState): string {
  const lines: string[] = ['flowchart LR']
  const nodeDefs: string[] = []
  const extraDefs = new Set<string>()

  // Collect all targets that have edges
  const targetPaths = new Set(state.edges.map(e => e.targetPath))

  for (const targetPath of targetPaths) {
    const sources = getConnectedSources(state.edges, targetPath)
    const logic = state.logicConfigs[targetPath] ?? defaultLogic()
    const tgtId = safeId(`tgt.${targetPath}`)

    const result = buildLogicSubgraph(sources, tgtId, logic)
    for (const def of result.nodeDefs) {
      if (!extraDefs.has(def)) {
        nodeDefs.push(`    ${def}`)
        extraDefs.add(def)
      }
    }
    for (const link of result.links) {
      const arrow = link.dotted ? '-.->' : '-->'
      const label = link.label ? ` |"${link.label}"|` : ''
      lines.push(`    ${link.from} ${label}${arrow} ${link.to}`)
    }
  }

  return [...nodeDefs, ...lines].join('\n')
}

interface SubgraphResult {
  nodeDefs: string[]
  links: { from: string; to: string; label?: string; dotted?: boolean }[]
}

let idCounter = 0
function freshId(base: string): string {
  return safeId(`n_${base}_${idCounter++}`)
}

function buildLogicSubgraph(
  sources: string[],
  tgtId: string,
  logic: TargetLogic,
): SubgraphResult {
  const nodeDefs: string[] = []
  const links: { from: string; to: string; label?: string; dotted?: boolean }[] = []
  const firstSrc = sources[0] ? safeId(`src.${sources[0]}`) : null

  function link(from: string, to: string, label?: string, dotted?: boolean) {
    links.push({ from, to, label, dotted })
  }

  switch (logic.type) {
    case 'identity':
    case 'transform': {
      if (logic.type === 'identity' && sources.length === 1 && firstSrc) {
        link(firstSrc, tgtId)
      } else if (logic.type === 'transform' && firstSrc) {
        link(firstSrc, tgtId, logic.expression)
      } else if (sources.length > 1) {
        // Multiple sources but identity/transform — use only first
        if (firstSrc) link(firstSrc, tgtId, sources.length > 1 ? `(uses only ${sources[0]})` : undefined)
      }
      break
    }

    case 'constant': {
      const cid = freshId('const')
      nodeDefs.push(`${cid}["${logic.value}"]`)
      link(cid, tgtId)
      break
    }

    case 'operation': {
      const opId = freshId('op')
      nodeDefs.push(`${opId}("${logic.expression}")`)
      for (const src of sources) {
        link(safeId(`src.${src}`), opId)
      }
      link(opId, tgtId)
      break
    }

    case 'condition': {
      if (!firstSrc) break
      const condId = freshId('cond')
      const condLabel = logic.condition.length > 30 ? logic.condition.slice(0, 28) + '…' : logic.condition
      nodeDefs.push(`${condId}{${condLabel}}`)
      link(firstSrc, condId)

      // True branch
      const trueSub = buildLogicSubgraph(sources, tgtId, logic.trueLogic)
      for (const def of trueSub.nodeDefs) nodeDefs.push(def)
      if (trueSub.links[0]) trueSub.links[0].label = 'yes'
      links.push(...trueSub.links)

      // False branch
      const falseSub = buildLogicSubgraph(sources, tgtId, logic.falseLogic)
      for (const def of falseSub.nodeDefs) nodeDefs.push(def)
      if (falseSub.links[0]) falseSub.links[0].label = 'no'
      links.push(...falseSub.links)

      // Wire condition → first node of each branch
      const trueFirst = trueSub.links[0]
      const falseFirst = falseSub.links[0]
      if (trueFirst) link(condId, trueFirst.from, 'yes', true)
      if (falseFirst) link(condId, falseFirst.from, 'no', true)
      break
    }

    case 'switch': {
      if (!firstSrc) break
      const swId = freshId('switch')
      nodeDefs.push(`${swId}{?}`)
      link(firstSrc, swId)

      for (const c of logic.cases) {
        const caseSub = buildLogicSubgraph(sources, tgtId, c.logic)
        for (const def of caseSub.nodeDefs) nodeDefs.push(def)
        if (caseSub.links[0]) caseSub.links[0].label = c.match
        links.push(...caseSub.links)
        if (caseSub.links[0]) link(swId, caseSub.links[0].from, `"${c.match}"`, true)
      }

      const defSub = buildLogicSubgraph(sources, tgtId, logic.defaultLogic)
      for (const def of defSub.nodeDefs) nodeDefs.push(def)
      if (defSub.links[0]) defSub.links[0].label = 'default'
      links.push(...defSub.links)
      if (defSub.links[0]) link(swId, defSub.links[0].from, 'default', true)
      break
    }

    case 'map': {
      if (!firstSrc) break
      const mapId = freshId('map')
      nodeDefs.push(`${mapId}("map")`)
      link(firstSrc, mapId, 'each')
      // Recurse for item logic
      const itemSub = buildLogicSubgraph([sources[0]], tgtId, logic.itemLogic)
      for (const def of itemSub.nodeDefs) nodeDefs.push(def)
      links.push(...itemSub.links)
      if (itemSub.links[0]) link(mapId, itemSub.links[0].from)
      else link(mapId, tgtId)
      break
    }
  }

  return { nodeDefs, links }
}

function safeId(s: string): string {
  return s.replace(/[^a-zA-Z0-9._[\]]/g, '_')
}
