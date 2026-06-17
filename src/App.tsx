import { useCallback, useState } from 'react'
import type { MappingState, MappingEdge, TargetLogic } from './types'
import { SchemaLoader } from './components/SchemaLoader'
import { GraphEditor } from './components/GraphEditor'
import { PreviewPanel } from './components/PreviewPanel'
import { ExportPanel } from './components/ExportPanel'
import { TargetConfig } from './components/TargetConfig'

const initialState: MappingState = {
  sourceSchema: null,
  targetSchema: null,
  edges: [],
  logicConfigs: {},
}

export default function App() {
  const [state, setState] = useState<MappingState>(initialState)
  const [selectedTarget, setSelectedTarget] = useState<string | null>(null)

  const updateState = useCallback((patch: Partial<MappingState> | ((prev: MappingState) => Partial<MappingState>)) => {
    setState(prev => ({ ...prev, ...(typeof patch === 'function' ? patch(prev) : patch) }))
  }, [])

  function addEdge(srcPath: string, tgtPath: string) {
    const id = `${srcPath}->${tgtPath}`
    updateState(prev => {
      if (prev.edges.some(e => e.id === id)) return {}
      return { edges: [...prev.edges, { id, sourcePath: srcPath, targetPath: tgtPath }] }
    })
  }

  function deleteEdgesForTarget(targetPath: string) {
    updateState(prev => ({ edges: prev.edges.filter(e => e.targetPath !== targetPath) }))
  }

  function deleteSingleEdge(id: string) {
    updateState(prev => ({ edges: prev.edges.filter(e => e.id !== id) }))
  }

  function setTargetLogic(targetPath: string, logic: TargetLogic) {
    updateState({
      logicConfigs: { ...state.logicConfigs, [targetPath]: logic },
    })
  }

  function removeTargetLogic(targetPath: string) {
    const next = { ...state.logicConfigs }
    delete next[targetPath]
    updateState({ logicConfigs: next })
  }

  const hasBothSchemas = state.sourceSchema !== null && state.targetSchema !== null

  return (
    <div className="app">
      <header className="app-header">
        <h1>JSON Schema Mapper</h1>
        <div className="header-loaders">
          <SchemaLoader side="source" state={state} update={updateState} />
          <SchemaLoader side="target" state={state} update={updateState} />
        </div>
      </header>
      <main className="app-main">
        {hasBothSchemas ? (
          <>
            <GraphEditor
              state={state}
              selectedTarget={selectedTarget}
              onSelectTarget={setSelectedTarget}
              onAddEdge={addEdge}
              onDeleteEdge={deleteSingleEdge}
              onDeleteEdgesForTarget={deleteEdgesForTarget}
            />
            <aside className="app-sidebar">
              {selectedTarget ? (
                <TargetConfig
                  key={selectedTarget}
                  targetPath={selectedTarget}
                  state={state}
                  onChangeLogic={setTargetLogic}
                  onDeleteLogic={removeTargetLogic}
                  onDeleteEdges={() => {
                    deleteEdgesForTarget(selectedTarget)
                    setSelectedTarget(null)
                  }}
                  onClose={() => setSelectedTarget(null)}
                />
              ) : (
                <div style={{ padding: 12, fontSize: 12, color: 'var(--text-dim)' }}>
                  <p><strong>How to use:</strong></p>
                  <p style={{ marginTop: 4 }}>1. Drag from a source dot (●) to a target dot (●) to connect fields.</p>
                  <p style={{ marginTop: 4 }}>2. Click a <strong>target</strong> field (right side) to configure logic.</p>
                  <p style={{ marginTop: 4 }}>3. Press Delete on an edge to remove it.</p>
                </div>
              )}
              <div style={{ flex: 1 }} />
              <PreviewPanel state={state} />
              <ExportPanel state={state} />
            </aside>
          </>
        ) : (
          <div className="empty-state">
            <div style={{ textAlign: 'center' }}>
              <p style={{ fontSize: 24, marginBottom: 8 }}>⬅ ➡</p>
              <p>Load both source and target schemas to begin mapping.</p>
              <div style={{ marginTop: 16, fontSize: 12, color: 'var(--text-dim)' }}>
                <p>Source: {state.sourceSchema ? '✓ loaded' : '✗ not loaded'}</p>
                <p>Target: {state.targetSchema ? '✓ loaded' : '✗ not loaded'}</p>
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  )
}
