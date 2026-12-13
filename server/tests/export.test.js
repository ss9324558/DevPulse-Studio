// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest'
import { downloadMarkdown } from '../../client/src/services/export.js'
afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  vi.useRealTimers()
})
it('downloads a Markdown report and revokes its temporary URL', () => {
  vi.useFakeTimers()
  const createObjectURL = vi.fn(() => 'blob:demo'),
    revokeObjectURL = vi.fn()
  const OriginalURL = URL
  vi.stubGlobal(
    'URL',
    class extends OriginalURL {
      static createObjectURL = createObjectURL
      static revokeObjectURL = revokeObjectURL
    },
  )
  let filename
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function () {
    filename = this.download
  })
  downloadMarkdown({
    module: 'readme-gen',
    mocked: true,
    score: 70,
    summary: 'A project',
    sections: [],
  })
  expect(filename).toBe('README.md')
  expect(createObjectURL).toHaveBeenCalledTimes(1)
  expect(createObjectURL.mock.calls[0][0].type).toBe('text/markdown;charset=utf-8')
  expect(document.querySelector('a')).toBeNull()
  vi.runAllTimers()
  expect(revokeObjectURL).toHaveBeenCalledWith('blob:demo')
})
