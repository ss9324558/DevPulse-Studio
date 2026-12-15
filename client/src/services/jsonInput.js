import { LOCAL_JSON_BYTES, REQUEST_LIMIT_BYTES } from '../../../shared/limits.js'

const encoder = new TextEncoder()
export const bytes = (text) => encoder.encode(text).byteLength

// Some parsers include user data in errors. Extract only a location, using
// the character offset when a line and column are unavailable.
function errorLocation(text, message) {
  const location = message.match(/line \d+ column \d+/i)?.[0]
  if (location) return location
  const offset = message.match(/position (\d+)/)?.[1]
  if (offset === undefined && !/end of JSON/i.test(message)) return ''
  const prefix = text.slice(0, offset === undefined ? text.length : Number(offset))
  const line = prefix.split('\n').length
  const column = prefix.length - prefix.lastIndexOf('\n')
  return 'line ' + line + ' column ' + column
}

export function parseInput(text, label) {
  if (bytes(text) > LOCAL_JSON_BYTES) throw new Error(label + ' exceeds 1 MiB.')
  try {
    return JSON.parse(text)
  } catch (error) {
    const point = errorLocation(text, error.message)
    throw new Error(
      label +
        ' must be valid JSON' +
        (point ? ' at ' + point : '') +
        '. Check quotes, commas and brackets.',
    )
  }
}

// JSON.stringify silently replaces non-finite numbers with null by default.
export function stringifyRequest(body, label, indent) {
  return JSON.stringify(
    body,
    (_, value) => {
      if (typeof value === 'number' && !Number.isFinite(value))
        throw new Error(label + ' requires finite numbers.')
      return value
    },
    indent,
  )
}

// The wire size includes the endpoint ID and excludes editor indentation.
export function checkRequestSize(body, label) {
  const serialized = stringifyRequest(body, label)
  if (bytes(serialized) > REQUEST_LIMIT_BYTES)
    throw new Error(label + ' exceeds 100 KiB. Use a smaller response.')
  return body
}

export const jsonTokens = /"(?:[^"\\]|\\.)*"|[{}\[\]:,]|[^\s"{}\[\]:,]+/g
// Reindent valid JSON without converting numbers, escapes or duplicate keys.
export function formatJson(text, label) {
  parseInput(text, label)
  let depth = 0,
    output = '',
    previous = ''
  for (const [token] of text.matchAll(jsonTokens)) {
    const closes = token === '}' || token === ']'
    const opened = previous === '{' || previous === '['
    if (closes) depth--
    if ((closes && !opened) || (!closes && opened) || previous === ',')
      output += '\n' + '  '.repeat(depth)
    if (previous === ':') output += ' '
    output += token
    if (output.length > LOCAL_JSON_BYTES)
      throw new Error(label + ' would exceed 1 MiB after formatting.')
    if ((token === '{' || token === '[') && ++depth > 65)
      throw new Error(label + ' exceeds the supported depth.')
    previous = token
  }
  parseInput(output, label)
  return output
}
