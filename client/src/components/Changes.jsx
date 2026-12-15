import React from 'react'
export const impacts = { breaking: 'Potential break', review: 'Review', added: 'Added' }
const advice = {
  'Type changed':
    'Check parsing and equality checks. Preserve the previous type or update consumers before deploying.',
  'Field removed':
    'A client may read this required field. Keep the original key while clients migrate.',
  'Missing in some records':
    'Check that clients handle the field being absent in individual records.',
  'Optional field absent':
    'Confirm that clients already tolerate this optional field being absent.',
  'Empty array limits comparison': 'Try responses with nonempty arrays to compare the item types.',
  'Fewer types observed':
    'Use more examples to confirm whether previously observed types still occur.',
  'Field added': 'Usually compatible. Check whether any client rejects unknown fields.',
}
export function Changes({ rows, validation }) {
  const transition = validation ? 'Expected → Actual' : 'Previous → Proposed'
  if (!rows.length) return null
  return (
    <table className="changes">
      <thead>
        <tr>
          <th>Field</th>
          <th>{transition}</th>
          <th>Impact</th>
        </tr>
      </thead>
      <tbody>
        {rows.map(
          ({ path, reason, impact = 'breaking', before, after, expected, actual }, index) => (
            <tr key={index + path + (reason || '')}>
              <td data-label="Field">
                <code>{path}</code>
                {reason && (
                  <details>
                    <summary>{reason}</summary>
                    {advice[reason]}
                  </details>
                )}
              </td>
              <td data-label={transition}>
                <code>
                  {before ?? expected} <span className="arrow">→</span> {after ?? actual}
                </code>
              </td>
              <td data-label="Impact">
                <strong className={impact}>{reason ? impacts[impact] : 'Mismatch'}</strong>
              </td>
            </tr>
          ),
        )}
      </tbody>
    </table>
  )
}
