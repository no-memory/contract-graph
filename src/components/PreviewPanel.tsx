import { useState } from 'react'
import type { MappingState, SchemaNode } from '../types'
import { executeMappings } from '../lib/mapping-engine'
import { flattenSchema } from '../lib/schema-parser'

interface Props {
  state: MappingState
}

export function PreviewPanel({ state }: Props) {
  const [sampleInput, setSampleInput] = useState('{}')
  const [previewOutput, setPreviewOutput] = useState('')

  const hasEdges = state.edges.length > 0

  function generateSample() {
    if (!state.sourceSchema) return
    const fields = flattenSchema(state.sourceSchema.children)
    const sample = buildSample(fields)
    setSampleInput(JSON.stringify(sample, null, 2))
  }

  function runPreview() {
    if (!hasEdges) return
    try {
      const input = JSON.parse(sampleInput)
      const output = executeMappings(state, input)
      setPreviewOutput(JSON.stringify(output, null, 2))
    } catch (e) {
      setPreviewOutput(`Error: ${e instanceof Error ? e.message : 'Invalid JSON input'}`)
    }
  }

  return (
    <div className="panel">
      <h3>Preview</h3>
      <div style={{ display: 'flex', gap: 4, marginBottom: 4 }}>
        <label style={{ flex: 1 }}>Sample Input</label>
        {state.sourceSchema && (
          <button onClick={generateSample} style={{ fontSize: 11 }}>Generate Sample</button>
        )}
      </div>
      <textarea
        value={sampleInput}
        onChange={e => setSampleInput(e.target.value)}
        style={{ width: '100%', marginBottom: 8, fontSize: 12 }}
      />
      <button onClick={runPreview} disabled={!hasEdges} style={{ marginBottom: 8, width: '100%' }}>
        Run Preview
      </button>
      {previewOutput && (
        <>
          <label>Output</label>
          <pre>{previewOutput}</pre>
        </>
      )}
      {!hasEdges && (
        <p style={{ fontSize: 12, color: 'var(--text-dim)' }}>
          Connect source fields to target fields to see preview.
        </p>
      )}
    </div>
  )
}

function buildSample(fields: SchemaNode[]): Record<string, unknown> {
  const output: Record<string, unknown> = {}
  for (const f of fields) {
    setByPath(output, f.path, sampleValue(f))
  }
  return output
}

function sampleValue(f: SchemaNode): unknown {
  if (f.enum && f.enum.length > 0) return f.enum[0]
  switch (f.type) {
    case 'string': return `sample_${f.name}`
    case 'number': return Math.round(Math.random() * 1000) / 10
    case 'integer': return Math.floor(Math.random() * 100)
    case 'boolean': return true
    case 'null': return null
    case 'array': return f.items ? [sampleValue(f.items)] : []
    case 'object': return {}
  }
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
