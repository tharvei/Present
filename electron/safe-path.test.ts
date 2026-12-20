import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { assertReadablePresentationPath } from './safe-path'

describe('assertReadablePresentationPath', () => {
  it('rejects missing, URL, and non-presentation paths', async () => {
    await expect(assertReadablePresentationPath('')).rejects.toThrow(/Missing/)
    await expect(assertReadablePresentationPath('https://docs.google.com/presentation/d/x')).rejects.toThrow(
      /Link/,
    )
    await expect(assertReadablePresentationPath('/tmp/notes.txt')).rejects.toThrow(/HTML/)
    await expect(assertReadablePresentationPath('/tmp/deck.pptx\0.jpg')).rejects.toThrow(/Invalid/)
  })

  it('accepts a regular pptx and rejects a Keynote package symlink', async () => {
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'present-safe-path-'))
    try {
      const pptx = path.join(dir, 'deck.pptx')
      await fs.writeFile(pptx, Buffer.from([0x50, 0x4b, 0x03, 0x04, 0x00]))
      await expect(assertReadablePresentationPath(pptx)).resolves.toBe(await fs.realpath(pptx))

      const md = path.join(dir, 'talk.md')
      await fs.writeFile(md, '# Slide\n')
      await expect(assertReadablePresentationPath(md)).resolves.toBe(await fs.realpath(md))

      const markdown = path.join(dir, 'talk.markdown')
      await fs.writeFile(markdown, '# Slide\n')
      await expect(assertReadablePresentationPath(markdown)).resolves.toBe(await fs.realpath(markdown))

      const html = path.join(dir, 'talk.html')
      await fs.writeFile(html, '<section class="slide">Hi</section>')
      await expect(assertReadablePresentationPath(html)).resolves.toBe(await fs.realpath(html))

      const htm = path.join(dir, 'talk.htm')
      await fs.writeFile(htm, '<p>Hi</p>')
      await expect(assertReadablePresentationPath(htm)).resolves.toBe(await fs.realpath(htm))

      const pkg = path.join(dir, 'Deck.key')
      await fs.mkdir(path.join(pkg, 'Index'), { recursive: true })
      await fs.writeFile(path.join(pkg, 'Index', 'Document.iwa'), 'iwa')
      await fs.symlink('/etc/passwd', path.join(pkg, 'escape'))
      await expect(assertReadablePresentationPath(pkg)).rejects.toThrow(/symbolic link/)
    } finally {
      await fs.rm(dir, { recursive: true, force: true })
    }
  })
})
