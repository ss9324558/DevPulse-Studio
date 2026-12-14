const errorMarker =
  /\b(?:[a-z]*error|fatal|exception|[a-z]+exception|ETIMEDOUT|ECONNREFUSED|ENOTFOUND|EAI_AGAIN|EPERM|EACCES|EADDRINUSE|timeout)\b/i

function signature(line) {
  return line
    .replace(/^\[?\d{4}-\d\d-\d\d[T ]\d\d:\d\d:\d\d(?:[.,]\d+)?(?:Z|[+-]\d\d:?\d\d)?\]?\s*/, '')
    .replace(/\b(request|trace|correlation)[_-]?id\s*[:=]\s*[\w.-]+/gi, '$1Id=*')
    .replace(/\b[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}\b/gi, '<uuid>')
    .replace(/\s+/g, ' ')
    .trim()
}

function errorMessage(line) {
  if (!line || /^at\s/.test(line)) return null
  if (line.startsWith('{')) {
    try {
      const record = JSON.parse(line)
      const message = record.message ?? record.msg
      if (typeof message === 'string') {
        const level = record.level ?? record.severity
        const failed =
          typeof level === 'number' ? level >= 50 : /^(error|fatal|critical)$/i.test(level)
        const code = typeof record.code === 'string' ? record.code + ' ' : ''
        const text = code + message
        if (failed) return 'ERROR ' + text
        return errorMarker.test(text) ? text : null
      }
    } catch {
      // Mixed log files may include partial JSON and plain text lines.
    }
  }
  return errorMarker.test(line) ? line : null
}

// Keep source line numbers so a diagnosis can be checked against the original input.
export function groupLogErrors(text) {
  const groups = new Map()
  let count = 0
  const lines = text.split(/\r?\n/)
  for (const [index, raw] of lines.entries()) {
    const line = errorMessage(raw.trim())
    if (!line) continue
    const key = signature(line)
    const group = groups.get(key)
    count++
    if (group) {
      group.count++
      group.lastLine = index + 1
    } else {
      groups.set(key, { count: 1, firstLine: index + 1, lastLine: index + 1, message: line })
    }
  }
  // Bounded ranking avoids sorting the entire set of distinct messages.
  const top = []
  for (const group of groups.values()) {
    const index = top.findIndex((item) => group.count > item.count)
    if (index >= 0) top.splice(index, 0, group)
    else if (top.length < 10) top.push(group)
    if (top.length > 10) top.pop()
  }
  return { count, distinct: groups.size, top }
}
