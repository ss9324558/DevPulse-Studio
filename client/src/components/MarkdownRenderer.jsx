import React from 'react'
// A small text-only Markdown subset. Raw HTML is always rendered as text.
export function MarkdownRenderer({ text = '' }) {
  const blocks = text.split(/(```[\s\S]*?```)/g)
  return (
    <div className="markdown">
      {blocks.map((block, index) =>
        block.startsWith('```') ? (
          <pre key={index}>
            <code>{block.replace(/^```[^\n]*\n?/, '').replace(/```$/, '')}</code>
          </pre>
        ) : (
          block.split('\n').map((line, number) => {
            const heading = line.match(/^(#{1,3})\s+(.*)$/)
            if (heading)
              return React.createElement(
                `h${heading[1].length + 1}`,
                { key: `${index}-${number}` },
                heading[2],
              )
            return line ? <p key={`${index}-${number}`}>{line}</p> : null
          })
        ),
      )}
    </div>
  )
}
