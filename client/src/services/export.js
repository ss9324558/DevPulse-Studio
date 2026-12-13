export function resultMarkdown(result, timestamp = new Date().toISOString()) {
  return `# ${result.module}\n\nExported ${timestamp}\n\n${result.mocked ? 'Deterministic demonstration result' : 'Analysis result'}\n\nScore ${result.score}/100\n\n${result.summary}\n\n${result.sections.map((section) => `## ${section.title}\n\nSeverity ${section.severity}\n\n${section.content}`).join('\n\n')}\n${result.diagram ? `\n## Architecture\n\n\`\`\`mermaid\n${result.diagram}\n\`\`\`\n` : ''}`
}
export function downloadMarkdown(result) {
  const url = URL.createObjectURL(
    new Blob([resultMarkdown(result)], { type: 'text/markdown;charset=utf-8' }),
  )
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = result.module === 'readme-gen' ? 'README.md' : `${result.module}.md`
  document.body.append(anchor)
  anchor.click()
  anchor.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
