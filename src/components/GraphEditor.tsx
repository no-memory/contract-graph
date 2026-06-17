import { useCallback, useEffect, useMemo, type CSSProperties } from 'react'
import {
  ReactFlow,
  Background,
  Controls,
  useNodesState,
  useEdgesState,
  Position,
  MarkerType,
  Handle,
  type Connection,
  type Edge,
  type Node,
  type NodeMouseHandler,
  type EdgeMouseHandler,
  type NodeProps,
} from '@xyflow/react'
import '@xyflow/react/dist/style.css'
import type { MappingState } from '../types'
import { flattenSchema } from '../lib/schema-parser'

interface Props {
  state: MappingState
  selectedTarget: string | null
  onSelectTarget: (path: string | null) => void
  onAddEdge: (srcPath: string, tgtPath: string) => void
  onDeleteEdge: (id: string) => void
  onDeleteEdgesForTarget: (targetPath: string) => void
}

// ---- Custom nodes: single handle ----

function SourceNode({ data }: NodeProps) {
  return (
    <div style={nodeStyle('src')}>
      <Handle type="source" position={Position.Right} />
      <span style={{ fontSize: 12 }}>{data.label as string}</span>
      {data.required ? <span style={{ color: 'var(--accent)', marginLeft: 4 }}>*</span> : null}
    </div>
  )
}

function TargetNode({ data, selected }: NodeProps & { selected?: boolean }) {
  return (
    <div style={{ ...nodeStyle('tgt'), ...(selected ? nodeSelectedStyle : {}) }}>
      <Handle type="target" position={Position.Left} />
      <span style={{ fontSize: 12 }}>{data.label as string}</span>
      {data.required ? <span style={{ color: 'var(--accent)', marginLeft: 4 }}>*</span> : null}
    </div>
  )
}

const nodeTypes = {
  sourceNode: SourceNode,
  targetNode: TargetNode,
}

// ---- Main ----

export function GraphEditor({
  state, selectedTarget,
  onSelectTarget, onAddEdge, onDeleteEdge, onDeleteEdgesForTarget,
}: Props) {
  const sourceFields = state.sourceSchema ? flattenSchema(state.sourceSchema.children) : []
  const targetFields = state.targetSchema ? flattenSchema(state.targetSchema.children) : []

  // Stable key to remount ReactFlow when schemas change
  const schemaKey = useMemo(
    () => `${state.sourceSchema?.path ?? 'nosrc'}|${state.targetSchema?.path ?? 'notgt'}`,
    [state.sourceSchema, state.targetSchema]
  )

  const connectedTargets = useMemo(
    () => new Set(state.edges.map(e => e.targetPath)),
    [state.edges]
  )

  // Node layout: source on left, target on right
  const initialNodes = useMemo(() => {
    const nodes: Node[] = []
    const gapY = 40, nodeH = 36

    sourceFields.forEach((f, i) => {
      nodes.push({
        id: `src.${f.path}`,
        type: 'sourceNode',
        position: { x: 50, y: 60 + i * (nodeH + gapY) },
        data: { label: f.path, required: f.required },
      })
    })

    targetFields.forEach((f, i) => {
      nodes.push({
        id: `tgt.${f.path}`,
        type: 'targetNode',
        position: { x: 500, y: 60 + i * (nodeH + gapY) },
        data: { label: f.path, required: f.required },
      })
    })

    return nodes
  }, [sourceFields, targetFields])

  // Derive ReactFlow edges from mapping state
  const rfEdges = useMemo(() =>
    state.edges.map(e => ({
      id: e.id,
      source: `src.${e.sourcePath}`,
      target: `tgt.${e.targetPath}`,
      type: 'smoothstep' as const,
      markerEnd: { type: MarkerType.ArrowClosed, width: 16, height: 16 },
      deletable: true,
    }))
  , [state.edges])

  const [nodes, setNodes, onNodesChange] = useNodesState(initialNodes)
  const [edges, setEdges, onEdgesChange] = useEdgesState<Edge>([])

  // Sync ReactFlow edges
  useEffect(() => { setEdges(rfEdges) }, [rfEdges, setEdges])

  // Update node styles when selection changes (lightweight, no re-mount)
  useEffect(() => {
    setNodes(nds => nds.map(n => {
      if (n.id.startsWith('tgt.')) {
        const path = n.id.replace('tgt.', '')
        const sel = path === selectedTarget
        return {
          ...n,
          data: { ...n.data, selected: sel, hasConnections: connectedTargets.has(path) },
          style: sel
            ? { border: '2px solid var(--accent)', boxShadow: '0 0 8px var(--accent)' }
            : undefined,
        }
      }
      return n
    }))
  }, [selectedTarget, connectedTargets, setNodes])

  // ---- Handlers ----

  const onConnect = useCallback((connection: Connection) => {
    if (connection.source && connection.target) {
      const srcPath = connection.source.replace('src.', '')
      const tgtPath = connection.target.replace('tgt.', '')
      onAddEdge(srcPath, tgtPath)
    }
  }, [onAddEdge])

  const onNodeClick: NodeMouseHandler = useCallback((_event, node) => {
    if (node.id.startsWith('src.')) {
      // Clicking source does nothing for now
      return
    }
    // Click target → select it
    const tgtPath = node.id.replace('tgt.', '')
    onSelectTarget(selectedTarget === tgtPath ? null : tgtPath)
  }, [onSelectTarget, selectedTarget])

  const onEdgeClick: EdgeMouseHandler = useCallback((_event, edge) => {
    // Click edge → select its target
    const tgtPath = edge.target.replace('tgt.', '')
    onSelectTarget(tgtPath)
  }, [onSelectTarget])

  const onEdgesDelete = useCallback((deletedEdges: Edge[]) => {
    for (const de of deletedEdges) {
      onDeleteEdge(de.id)
    }
  }, [onDeleteEdge])

  const onPaneClick = useCallback(() => {
    onSelectTarget(null)
  }, [onSelectTarget])

  return (
    <div style={{ flex: 1, position: 'relative' }}>
      <ReactFlow
        key={schemaKey}
        nodes={nodes}
        edges={edges}
        nodeTypes={nodeTypes}
        onNodesChange={onNodesChange}
        onEdgesChange={onEdgesChange}
        onConnect={onConnect}
        onNodeClick={onNodeClick}
        onEdgeClick={onEdgeClick}
        onEdgesDelete={onEdgesDelete}
        onPaneClick={onPaneClick}
        fitView
        attributionPosition="bottom-left"
        deleteKeyCode={['Backspace', 'Delete']}
      >
        <Background />
        <Controls />
      </ReactFlow>
      <div style={{
        position: 'absolute', bottom: 8, left: 8,
        fontSize: 11, color: 'var(--text-dim)',
        background: 'var(--bg)', padding: '2px 6px', borderRadius: 3,
      }}>
        src: {sourceFields.length} fields | tgt: {targetFields.length} fields | nodes: {nodes.length} | edges: {edges.length}
      </div>
    </div>
  )
}

// ---- Styles ----

function nodeStyle(side: 'src' | 'tgt'): CSSProperties {
  return {
    background: side === 'src' ? '#0d3b66' : '#1b4332',
    color: '#eee',
    border: `1px solid ${side === 'src' ? '#4fc3f7' : '#81c784'}`,
    borderRadius: 4,
    fontSize: 12,
    padding: '4px 10px',
    width: 200,
    position: 'relative' as const,
    cursor: side === 'tgt' ? 'pointer' : 'default',
  }
}

const nodeSelectedStyle: CSSProperties = {
  border: '2px solid var(--accent)',
  boxShadow: '0 0 8px var(--accent)',
}
