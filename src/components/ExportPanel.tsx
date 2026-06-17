import { useEffect, useMemo, useRef, useState } from 'react'
import mermaid from 'mermaid'
import type { MappingState } from '../types'
import { generateJolt } from '../lib/jolt-gen'
import { buildMermaidGraph } from '../lib/mermaid-gen'

mermaid.initialize({
  startOnLoad: false,
  theme: 'dark',
  themeVariables: {
    primaryColor: '#0f3460',
    primaryTextColor: '#eee',
    lineColor: '#4fc3f7',
    secondaryColor: '#1b4332',
    tertiaryColor: '#0d3b66',
  },
})

interface Props {
  state: MappingState
}

export function ExportPanel({ state }: Props) {
  const [activeTab, setActiveTab] = useState<'jolt' | 'mermaid' | 'preview'>('jolt')

  const joltText = useMemo(() => generateJolt(state), [state.edges, state.logicConfigs])
  const mermaidText = useMemo(() => buildMermaidGraph(state), [state.edges, state.logicConfigs])

  const displayText = activeTab === 'jolt' ? joltText : mermaidText

  function copyToClipboard() {
    navigator.clipboard.writeText(activeTab === 'preview' ? mermaidText : displayText)
  }

  return (
    <div className="panel">
      <h3>Export</h3>
      <div style={{ display: 'flex', gap: 4, marginBottom: 8 }}>
        <button
          onClick={() => setActiveTab('jolt')}
          style={{ background: activeTab === 'jolt' ? 'var(--accent)' : undefined }}
        >
          Jolt
        </button>
        <button
          onClick={() => setActiveTab('mermaid')}
          style={{ background: activeTab === 'mermaid' ? 'var(--accent)' : undefined }}
        >
          Mermaid
        </button>
        <button
          onClick={() => setActiveTab('preview')}
          style={{ background: activeTab === 'preview' ? 'var(--accent)' : undefined }}
        >
          Preview
        </button>
      </div>

      {activeTab === 'preview' ? (
        <MermaidPreview code={mermaidText} />
      ) : (
        <pre style={{ maxHeight: 200, overflowY: 'auto', fontSize: 12 }}>{displayText}</pre>
      )}

      <button onClick={copyToClipboard} style={{ marginTop: 8, width: '100%' }}>
        Copy {activeTab === 'preview' ? 'Mermaid' : activeTab === 'jolt' ? 'Jolt' : 'Mermaid'} to Clipboard
      </button>
    </div>
  )
}

function MermaidPreview({ code }: { code: string }) {
  const containerRef = useRef<HTMLDivElement>(null)
  const [svg, setSvg] = useState('')
  const [error, setError] = useState('')

  useEffect(() => {
    let cancelled = false
    async function render() {
      if (!code.trim()) return
      try {
        const id = `mermaid-${Math.random().toString(36).slice(2, 8)}`
        const { svg: rendered } = await mermaid.render(id, code)
        if (!cancelled) {
          setSvg(rendered)
          setError('')
        }
      } catch (e) {
        if (!cancelled) {
          setError(e instanceof Error ? e.message : 'Render error')
          setSvg('')
        }
      }
    }
    render()
    return () => { cancelled = true }
  }, [code])

  if (error) {
    return <pre style={{ fontSize: 12, color: 'var(--accent)' }}>{error}</pre>
  }

  if (!svg) {
    return <p style={{ fontSize: 12, color: 'var(--text-dim)' }}>Draw edges to see diagram.</p>
  }

  return (
    <div
      ref={containerRef}
      style={{ background: '#fff', borderRadius: 4, padding: 8, overflow: 'auto', maxHeight: 250 }}
      dangerouslySetInnerHTML={{ __html: svg }}
    />
  )
}
