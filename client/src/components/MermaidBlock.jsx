import React, { Component, useId } from 'react'

export function parseFlowchart(source) {
  const lines = source
    .trim()
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
  if (!/^flowchart (LR|TD)$/.test(lines.shift() || ''))
    throw new Error('This preview supports LR and TD flowcharts.')
  const nodes = new Map()
  const edges = []
  for (const line of lines) {
    const node = line.match(/^([A-Za-z][\w]*)\["([^"<>]{1,60})"\]$/)
    const edge = line.match(/^([A-Za-z][\w]*)\s*-->\s*([A-Za-z][\w]*)$/)
    if (node) nodes.set(node[1], node[2])
    else if (edge) edges.push([edge[1], edge[2]])
    else
      throw new Error('Preview unavailable for this Mermaid syntax. The source is available below.')
  }
  if (
    !nodes.size ||
    nodes.size > 12 ||
    edges.length > 20 ||
    edges.some((edge) => edge.some((id) => !nodes.has(id)))
  )
    throw new Error('Diagram has missing nodes or exceeds preview limits.')
  return { nodes: [...nodes], edges, vertical: source.trim().startsWith('flowchart TD') }
}

function Flowchart({ source }) {
  const { nodes, edges, vertical } = parseFlowchart(source)
  const arrow = useId().replace(/:/g, '')
  const position = (id) => {
    const index = nodes.findIndex(([node]) => node === id)
    return vertical ? [20, 20 + index * 100] : [20 + index * 190, 20]
  }
  const width = vertical ? 210 : nodes.length * 190 + 20
  const height = vertical ? nodes.length * 100 + 20 : 110
  return (
    <svg
      className="flowchart"
      viewBox={`0 0 ${width} ${height}`}
      role="img"
      aria-label="Repository architecture preview"
    >
      <defs>
        <marker id={arrow} markerWidth="10" markerHeight="10" refX="8" refY="5" orient="auto">
          <path d="M0,0 L10,5 L0,10" fill="#a99fff" />
        </marker>
      </defs>
      {edges.map(([from, to], index) => {
        const [x1, y1] = position(from)
        const [x2, y2] = position(to)
        return (
          <line
            key={index}
            x1={x1 + (vertical ? 75 : 150)}
            y1={y1 + (vertical ? 60 : 30)}
            x2={x2 + (vertical ? 75 : 0)}
            y2={y2 + (vertical ? 0 : 30)}
            stroke="#a99fff"
            markerEnd={`url(#${arrow})`}
          />
        )
      })}
      {nodes.map(([id, label]) => {
        const [x, y] = position(id)
        return (
          <g key={id}>
            <rect x={x} y={y} width="150" height="60" rx="8" fill="#202b44" stroke="#766bff" />
            <text x={x + 75} y={y + 35} textAnchor="middle" fill="#e9eef7" fontSize="11">
              {label}
            </text>
          </g>
        )
      })}
    </svg>
  )
}
class DiagramBoundary extends Component {
  state = { error: null }
  static getDerivedStateFromError(error) {
    return { error: error.message }
  }
  render() {
    return this.state.error ? <p role="status">{this.state.error}</p> : this.props.children
  }
}
export function MermaidBlock({ source }) {
  return (
    <section className="diagram">
      <DiagramBoundary key={source}>
        <Flowchart source={source} />
      </DiagramBoundary>
      <details>
        <summary>Mermaid source</summary>
        <pre>{source}</pre>
      </details>
    </section>
  )
}
