import { useState } from 'react'
import type { MappingState, SchemaNode } from '../types'
import { parseJsonSchema } from '../lib/schema-parser'

interface Props {
  side: 'source' | 'target'
  state: MappingState
  update: (patch: Partial<MappingState>) => void
}

interface OpenApiEndpoint {
  path: string
  method: string
  operationId?: string
  requestBody?: { contentType: string; schema: object }[]
  responses: Record<string, { description: string; contentType: string; schema?: object }>
}

export function SchemaLoader({ side, state, update }: Props) {
  const [raw, setRaw] = useState('')
  const [error, setError] = useState('')
  const [isOpenApi, setIsOpenApi] = useState(false)
  const [endpoints, setEndpoints] = useState<OpenApiEndpoint[]>([])
  const [selectedEndpoint, setSelectedEndpoint] = useState('')
  const [selectedBody, setSelectedBody] = useState('')

  function handleParse() {
    setError('')
    try {
      const parsed = JSON.parse(raw)

      // Check if OpenAPI
      if (parsed.openapi || parsed.swagger) {
        const eps = extractEndpoints(parsed)
        setEndpoints(eps)
        setIsOpenApi(true)
        if (eps.length > 0) {
          setSelectedEndpoint(`${eps[0].method}:${eps[0].path}`)
          setSelectedBody('')
        }
        return
      }

      // Plain JSON Schema
      const nodes = parseJsonSchema(parsed)
      const root: SchemaNode = {
        path: '',
        name: 'root',
        type: 'object',
        required: true,
        children: nodes,
      }
      if (side === 'source') {
        update({ sourceSchema: root })
      } else {
        update({ targetSchema: root })
      }
      setIsOpenApi(false)
    } catch {
      setError('Invalid JSON')
    }
  }

  function handleSelectEndpoint(epKey: string) {
    setSelectedEndpoint(epKey)
    setSelectedBody('')
    const ep = endpoints.find(e => `${e.method}:${e.path}` === epKey)
    if (ep && ep.requestBody && ep.requestBody.length > 0) {
      setSelectedBody(`request:${ep.requestBody[0].contentType}`)
    } else if (ep && Object.keys(ep.responses).length > 0) {
      const [code, resp] = Object.entries(ep.responses)[0]
      setSelectedBody(`response:${code}:${resp.contentType}`)
    }
  }

  function handleSelectBody(bodyKey: string) {
    setSelectedBody(bodyKey)
  }

  function handleApplyOpenApi() {
    if (!selectedEndpoint) return
    const ep = endpoints.find(e => `${e.method}:${e.path}` === selectedEndpoint)
    if (!ep) return

    let schema: object | undefined

    if (selectedBody.startsWith('request:')) {
      const ct = selectedBody.replace('request:', '')
      schema = ep.requestBody?.find(r => r.contentType === ct)?.schema
    } else if (selectedBody.startsWith('response:')) {
      const parts = selectedBody.replace('response:', '').split(':')
      const code = parts[0]
      const ct = parts.slice(1).join(':')
      schema = ep.responses[code]?.schema
    }

    if (!schema) {
      setError('No schema found for selected body')
      return
    }

    const nodes = parseJsonSchema(schema)
    const root: SchemaNode = {
      path: '',
      name: 'root',
      type: 'object',
      required: true,
      children: nodes,
    }
    if (side === 'source') {
      update({ sourceSchema: root })
    } else {
      update({ targetSchema: root })
    }
  }

  function bodyOptions(ep: OpenApiEndpoint): { key: string; label: string }[] {
    const opts: { key: string; label: string }[] = []
    if (ep.requestBody) {
      for (const rb of ep.requestBody) {
        opts.push({ key: `request:${rb.contentType}`, label: `Request (${rb.contentType})` })
      }
    }
    for (const [code, resp] of Object.entries(ep.responses)) {
      opts.push({ key: `response:${code}:${resp.contentType}`, label: `Response ${code} (${resp.contentType})` })
    }
    return opts
  }

  const label = side === 'source' ? 'Source Schema' : 'Target Schema'

  return (
    <div style={{ flex: 1, display: 'flex', gap: 8, alignItems: 'center' }}>
      <textarea
        placeholder={`Paste ${label} (JSON Schema or OpenAPI)...`}
        value={raw}
        onChange={e => setRaw(e.target.value)}
        style={{ flex: 1, minHeight: 52, maxHeight: 52, fontSize: 12 }}
      />
      <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
        <button onClick={handleParse} style={{ whiteSpace: 'nowrap' }}>
          Parse {side === 'source' ? 'Source' : 'Target'}
        </button>
        {isOpenApi && (
          <>
            <select value={selectedEndpoint} onChange={e => handleSelectEndpoint(e.target.value)}>
              {endpoints.map(ep => {
                const key = `${ep.method}:${ep.path}`
                return <option key={key} value={key}>{ep.method.toUpperCase()} {ep.path}</option>
              })}
            </select>
            {selectedEndpoint && (() => {
              const ep = endpoints.find(e => `${e.method}:${e.path}` === selectedEndpoint)
              if (!ep) return null
              const opts = bodyOptions(ep)
              return opts.length > 0 ? (
                <select value={selectedBody} onChange={e => handleSelectBody(e.target.value)}>
                  {opts.map(o => <option key={o.key} value={o.key}>{o.label}</option>)}
                </select>
              ) : null
            })()}
            <button onClick={handleApplyOpenApi}>Apply</button>
          </>
        )}
      </div>
      {error && <span style={{ color: 'var(--accent)', fontSize: 11, whiteSpace: 'nowrap' }}>{error}</span>}
    </div>
  )
}

// ---- OpenAPI extraction ----

function extractEndpoints(spec: Record<string, unknown>): OpenApiEndpoint[] {
  const paths = spec.paths as Record<string, Record<string, unknown>> | undefined
  if (!paths) return []

  const result: OpenApiEndpoint[] = []

  for (const [path, methods] of Object.entries(paths)) {
    if (!methods || typeof methods !== 'object') continue
    for (const [method, op] of Object.entries(methods as Record<string, unknown>)) {
      if (!['get', 'post', 'put', 'patch', 'delete', 'options', 'head'].includes(method)) continue
      const operation = op as Record<string, unknown>
      if (!operation) continue

      const ep: OpenApiEndpoint = {
        path,
        method: method.toUpperCase(),
        operationId: operation.operationId as string | undefined,
        requestBody: extractRequestBody(operation.requestBody as Record<string, unknown> | undefined),
        responses: extractResponses(operation.responses as Record<string, unknown> | undefined),
      }
      result.push(ep)
    }
  }

  return result
}

function extractRequestBody(rb: Record<string, unknown> | undefined): OpenApiEndpoint['requestBody'] {
  if (!rb) return undefined
  const content = rb.content as Record<string, { schema?: object }> | undefined
  if (!content) return undefined
  return Object.entries(content).map(([ct, body]) => ({
    contentType: ct,
    schema: body.schema ?? {},
  }))
}

function extractResponses(responses: Record<string, unknown> | undefined): OpenApiEndpoint['responses'] {
  if (!responses) return {}
  const result: OpenApiEndpoint['responses'] = {}
  for (const [code, resp] of Object.entries(responses)) {
    const r = resp as Record<string, unknown>
    const content = r.content as Record<string, { schema?: object }> | undefined
    const first = content ? Object.entries(content)[0] : null
    if (first) {
      result[code] = {
        description: (r.description as string) ?? '',
        contentType: first[0],
        schema: first[1].schema,
      }
    }
  }
  return result
}
