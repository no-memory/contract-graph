import { useState } from 'react'
import type { MappingState, TargetLogic } from '../types'
import { getConnectedSources, defaultLogic } from '../types'

interface Props {
  targetPath: string
  state: MappingState
  onChangeLogic: (targetPath: string, logic: TargetLogic) => void
  onDeleteLogic: (targetPath: string) => void
  onDeleteEdges: () => void
  onClose: () => void
}

export function TargetConfig({
  targetPath, state, onChangeLogic, onDeleteLogic, onDeleteEdges, onClose,
}: Props) {
  const currentLogic = state.logicConfigs[targetPath] ?? defaultLogic()
  const [logic, setLogic] = useState<TargetLogic>(currentLogic)

  const connectedSources = getConnectedSources(state.edges, targetPath)

  function updateLogic(l: TargetLogic) {
    setLogic(l)
    onChangeLogic(targetPath, l)
  }

  function resetToIdentity() {
    onDeleteLogic(targetPath)
    setLogic(defaultLogic())
  }

  return (
    <div className="panel" style={{ overflowY: 'auto', maxHeight: '45%', flexShrink: 0 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
        <h3 style={{ margin: 0, fontSize: 12 }}>Target: {targetPath}</h3>
        <div style={{ display: 'flex', gap: 4 }}>
          <button onClick={onDeleteEdges} style={{ fontSize: 11, background: 'none', border: '1px solid var(--accent)', color: 'var(--accent)' }}>Disconnect all</button>
          <button onClick={onClose} style={{ background: 'none', border: 'none', fontSize: 16, cursor: 'pointer' }}>✕</button>
        </div>
      </div>

      {/* Connected sources */}
      <div style={{ marginBottom: 8 }}>
        <label>Connected Sources ({connectedSources.length})</label>
        {connectedSources.length === 0 ? (
          <p style={{ fontSize: 12, color: 'var(--text-dim)', marginTop: 4 }}>
            No sources connected. Drag from source dots to this target.
          </p>
        ) : (
          <ul style={{ fontSize: 12, margin: '4px 0 0 16px', color: 'var(--src-color)' }}>
            {connectedSources.map(s => <li key={s}>{s}</li>)}
          </ul>
        )}
      </div>

      {/* Logic type selector */}
      <div style={{ marginBottom: 8 }}>
        <label>Logic Type</label>
        <select
          value={logic.type}
          onChange={e => {
            const type = e.target.value as TargetLogic['type']
            updateLogic(makeDefaultLogic(type))
          }}
        >
          <option value="identity">Identity (pass through)</option>
          <option value="constant">Constant value</option>
          <option value="transform">Transform</option>
          <option value="condition">Condition (if/else)</option>
          <option value="switch">Switch (multi-way)</option>
          <option value="operation">Combine inputs</option>
          <option value="map">Array map</option>
        </select>
        {logic.type !== 'identity' && (
          <button onClick={resetToIdentity} style={{ fontSize: 11, marginLeft: 6, background: 'none' }}>Reset</button>
        )}
      </div>

      {/* Logic-specific form */}
      <LogicForm
        logic={logic}
        onChange={updateLogic}
        connectedSources={connectedSources}
      />
    </div>
  )
}

// ---- Logic form per type ----

function LogicForm({
  logic, onChange, connectedSources,
}: {
  logic: TargetLogic
  onChange: (l: TargetLogic) => void
  connectedSources: string[]
}) {
  const srcNames = connectedSources.map(s => s.split('.').pop() ?? s)
  const firstSrc = srcNames[0] ?? 'value'

  switch (logic.type) {
    case 'identity':
      if (connectedSources.length === 0) {
        return <p style={{ fontSize: 12, color: 'var(--text-dim)' }}>Connect source fields to this target first.</p>
      }
      if (connectedSources.length === 1) {
        return <p style={{ fontSize: 12, color: 'var(--text-dim)' }}>Pass <code>{connectedSources[0]}</code> through unchanged.</p>
      }
      return (
        <p style={{ fontSize: 12, color: 'var(--accent)' }}>
          Multiple sources connected but logic is "identity". Only the first source will be used. Switch to "Combine inputs" to use all of them.
        </p>
      )

    case 'constant':
      return (
        <div>
          <label>Value</label>
          <input
            type="text"
            value={logic.value}
            onChange={e => onChange({ ...logic, value: e.target.value })}
            placeholder='e.g. "default", 0, null, true'
            style={{ width: '100%' }}
          />
          <p style={{ fontSize: 11, color: 'var(--text-dim)', marginTop: 4 }}>
            Sources connected are ignored; always outputs this constant.
          </p>
        </div>
      )

    case 'transform':
      return (
        <div>
          <label>Expression</label>
          <input
            type="text"
            value={logic.expression}
            onChange={e => onChange({ ...logic, expression: e.target.value })}
            placeholder={`e.g. ${firstSrc}.toUpperCase(), ${firstSrc} * 100`}
            style={{ width: '100%' }}
          />
          {connectedSources.length === 1 ? (
            <p style={{ fontSize: 11, color: 'var(--text-dim)', marginTop: 4 }}>
              Use <code>{firstSrc}</code> to reference the input value.
            </p>
          ) : (
            <p style={{ fontSize: 11, color: 'var(--accent)', marginTop: 4 }}>
              Multiple sources connected. Only <code>{firstSrc}</code> is available. Use "Combine inputs" for multi-source logic.
            </p>
          )}
        </div>
      )

    case 'operation':
      return (
        <div>
          <label>Template</label>
          <input
            type="text"
            value={logic.expression}
            onChange={e => onChange({ ...logic, expression: e.target.value })}
            placeholder={`e.g. \${${srcNames.join('}} $${')}`}
            style={{ width: '100%' }}
          />
          <p style={{ fontSize: 11, color: 'var(--text-dim)', marginTop: 4 }}>
            Available variables: {srcNames.map(n => <code key={n}>$&#123;{n}&#125;</code>).reduce((a, b) => <>{a}, {b}</>)}
          </p>
        </div>
      )

    case 'condition': {
      const thenLogic = logic.trueLogic
      const elseLogic = logic.falseLogic
      return (
        <div>
          <label>Condition (JS expression, use <code>{firstSrc}</code>)</label>
          <input
            type="text"
            value={logic.condition}
            onChange={e => onChange({ ...logic, condition: e.target.value })}
            placeholder={`e.g. ${firstSrc} > 0, ${firstSrc} !== null`}
            style={{ width: '100%' }}
          />
          <div style={{ marginTop: 8, padding: 6, background: 'var(--surface)', borderRadius: 4 }}>
            <label style={{ color: '#81c784' }}>When True</label>
            <SubLogic value={thenLogic} onChange={l => onChange({ ...logic, trueLogic: l })} connectedSources={connectedSources} />
          </div>
          <div style={{ marginTop: 6, padding: 6, background: 'var(--surface)', borderRadius: 4 }}>
            <label style={{ color: 'var(--accent)' }}>When False</label>
            <SubLogic value={elseLogic} onChange={l => onChange({ ...logic, falseLogic: l })} connectedSources={connectedSources} />
          </div>
        </div>
      )
    }

    case 'switch':
      return (
        <div>
          {logic.cases.map((c, i) => (
            <div key={i} style={{ marginBottom: 6, padding: 6, background: 'var(--surface)', borderRadius: 4 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                <label>Match</label>
                <input
                  type="text"
                  value={c.match}
                  onChange={e => {
                    const cases = [...logic.cases]
                    cases[i] = { ...cases[i], match: e.target.value }
                    onChange({ ...logic, cases })
                  }}
                  placeholder='e.g. "A"'
                  style={{ flex: 1 }}
                />
                <button onClick={() => {
                  onChange({ ...logic, cases: logic.cases.filter((_, j) => j !== i) })
                }} style={{ fontSize: 11, background: 'none' }}>✕</button>
              </div>
              <SubLogic value={c.logic} onChange={l => {
                const cases = [...logic.cases]
                cases[i] = { ...cases[i], logic: l }
                onChange({ ...logic, cases })
              }} connectedSources={connectedSources} />
            </div>
          ))}
          <button onClick={() => {
            onChange({ ...logic, cases: [...logic.cases, { match: '', logic: defaultLogic() }] })
          }}>+ Add case</button>
          <div style={{ marginTop: 8, padding: 6, background: 'var(--surface)', borderRadius: 4 }}>
            <label>Default</label>
            <SubLogic value={logic.defaultLogic} onChange={l => onChange({ ...logic, defaultLogic: l })} connectedSources={connectedSources} />
          </div>
        </div>
      )

    case 'map':
      return (
        <div>
          <label>Item Logic</label>
          <SubLogic value={logic.itemLogic} onChange={l => onChange({ ...logic, itemLogic: l })} connectedSources={connectedSources} />
          <p style={{ fontSize: 11, color: 'var(--text-dim)', marginTop: 4 }}>
            Applied to each item of the source array.
          </p>
        </div>
      )
  }
  return null
}

function SubLogic({
  value, onChange, connectedSources,
}: {
  value: TargetLogic
  onChange: (l: TargetLogic) => void
  connectedSources: string[]
}) {
  const firstSrc = connectedSources.map(s => s.split('.').pop() ?? 'value')[0] ?? 'value'
  return (
    <div style={{ marginTop: 4 }}>
      <select
        value={value.type}
        onChange={e => onChange(makeDefaultLogic(e.target.value as TargetLogic['type']))}
        style={{ marginBottom: 4 }}
      >
        <option value="identity">Identity</option>
        <option value="constant">Constant</option>
        <option value="transform">Transform</option>
      </select>
      {value.type === 'constant' && (
        <input
          type="text"
          value={value.value}
          onChange={e => onChange({ ...value, value: e.target.value })}
          placeholder="value"
          style={{ width: '100%' }}
        />
      )}
      {value.type === 'transform' && (
        <input
          type="text"
          value={value.expression}
          onChange={e => onChange({ ...value, expression: e.target.value })}
          placeholder={`e.g. ${firstSrc}`}
          style={{ width: '100%' }}
        />
      )}
    </div>
  )
}

function makeDefaultLogic(type: TargetLogic['type']): TargetLogic {
  switch (type) {
    case 'identity': return { type: 'identity' }
    case 'constant': return { type: 'constant', value: '' }
    case 'transform': return { type: 'transform', expression: '' }
    case 'condition': return { type: 'condition', condition: '', trueLogic: defaultLogic(), falseLogic: defaultLogic() }
    case 'switch': return { type: 'switch', cases: [], defaultLogic: defaultLogic() }
    case 'operation': return { type: 'operation', expression: '' }
    case 'map': return { type: 'map', itemLogic: defaultLogic() }
  }
}
