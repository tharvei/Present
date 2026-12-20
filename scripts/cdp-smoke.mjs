#!/usr/bin/env node
/**
 * CDP smoke against Present with PRESENT_REMOTE_DEBUG=1 (:9222).
 * Usage: node scripts/cdp-smoke.mjs
 */
import { existsSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..')
const PPTX = path.join(ROOT, 'samples/demo.pptx')
const PDF = path.join(ROOT, 'samples/demo.pdf')
const MD = path.join(ROOT, 'samples/demo.md')
const HTML = path.join(ROOT, 'samples/sovereign-lora-industrial-rca-16x9.html')
const KEY = path.join(ROOT, 'samples/smoke.key')

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

async function getWsUrl() {
  const list = await fetch('http://127.0.0.1:9222/json/list').then((r) => r.json())
  const page = list.find((p) => p.type === 'page' && /localhost|present/i.test(p.url || ''))
  if (!page?.webSocketDebuggerUrl) throw new Error('No Present page on CDP :9222')
  return page.webSocketDebuggerUrl
}

class Cdp {
  constructor(ws) {
    this.ws = ws
    this.nextId = 1
    this.pending = new Map()
    ws.addEventListener('message', (ev) => {
      const msg = JSON.parse(ev.data)
      if (msg.id && this.pending.has(msg.id)) {
        const { resolve, reject } = this.pending.get(msg.id)
        this.pending.delete(msg.id)
        if (msg.error) reject(new Error(JSON.stringify(msg.error)))
        else resolve(msg.result)
      }
    })
  }
  send(method, params = {}) {
    const id = this.nextId++
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject })
      this.ws.send(JSON.stringify({ id, method, params }))
    })
  }
  async eval(expression) {
    const r = await this.send('Runtime.evaluate', {
      expression,
      awaitPromise: true,
      returnByValue: true,
      userGesture: true,
    })
    if (r.exceptionDetails) {
      throw new Error(r.exceptionDetails.text || JSON.stringify(r.exceptionDetails))
    }
    return r.result?.value
  }
}

async function waitLoaded(cdp, { expectName, timeoutMs }) {
  const start = Date.now()
  let last = null
  while (Date.now() - start < timeoutMs) {
    last = await cdp.eval(`(() => {
      const err = document.querySelector('.error-banner')?.textContent?.trim() || null
      const title = document.querySelector('header')?.innerText || ''
      const body = document.body.innerText.slice(0, 500)
      const hasStage = Boolean(document.querySelector('.stage-stack, .stage, canvas'))
      const empty = Boolean(document.querySelector('.empty-state'))
      const converting = /Converting Keynote/i.test(body)
      return { err, title, body, hasStage, empty, converting }
    })()`)
    if (last.err) return { ok: false, ...last }
    if (
      expectName &&
      last.hasStage &&
      !last.empty &&
      new RegExp(expectName.replace('.', '\\.'), 'i').test(last.title)
    ) {
      return { ok: true, ...last }
    }
    await sleep(400)
  }
  return { ok: false, timeout: true, ...last }
}

const ws = new WebSocket(await getWsUrl())
await new Promise((resolve, reject) => {
  ws.addEventListener('open', resolve)
  ws.addEventListener('error', reject)
})
const cdp = new Cdp(ws)
await cdp.send('Runtime.enable')

const results = []

async function openAndCheck(name, filePath, expectName, timeoutMs) {
  console.log(`\n=== ${name} ===`)
  if (!existsSync(filePath)) {
    results.push({ name, skip: true })
    console.log('SKIP')
    return
  }
  await cdp.eval(`(async () => {
    await window.present.openPath(${JSON.stringify(filePath)})
  })()`)
  const result = await waitLoaded(cdp, { expectName, timeoutMs })
  console.log(JSON.stringify(result, null, 2))
  results.push({ name, filePath, ...result })
}

await openAndCheck('pptx', PPTX, 'demo.pptx', 30_000)
await openAndCheck('pdf', PDF, 'demo.pdf', 30_000)
await openAndCheck('markdown', MD, 'demo.md', 30_000)
await openAndCheck('html', HTML, 'sovereign-lora-industrial-rca-16x9.html', 30_000)

if (existsSync(KEY)) {
  // Keynote may fail Automation on CI hosts — accept clean error banner without IPC prefix.
  await cdp.eval(`(async () => { await window.present.openPath(${JSON.stringify(KEY)}) })()`)
  const start = Date.now()
  let keyResult = null
  while (Date.now() - start < 400_000) {
    keyResult = await cdp.eval(`(() => {
      const err = document.querySelector('.error-banner')?.textContent?.trim() || null
      const title = document.querySelector('header')?.innerText || ''
      const body = document.body.innerText.slice(0, 400)
      const hasStage = Boolean(document.querySelector('.stage-stack, .stage, canvas')) && !document.querySelector('.empty-state')
      return { err, title, body, hasStage, converting: /Converting Keynote/i.test(body) }
    })()`)
    if (keyResult.hasStage && /smoke\\.key/i.test(keyResult.title)) {
      keyResult.ok = true
      break
    }
    if (keyResult.err) {
      keyResult.ok = !/Error invoking remote method/i.test(keyResult.err)
      keyResult.expectedFailure = /Keynote|Automation|convert/i.test(keyResult.err)
      break
    }
    await sleep(1000)
  }
  if (!keyResult?.ok && !keyResult?.err) keyResult = { ok: false, timeout: true, ...keyResult }
  console.log('\n=== keynote ===')
  console.log(JSON.stringify(keyResult, null, 2))
  results.push({ name: 'keynote', ...keyResult })
} else {
  results.push({ name: 'keynote', skip: true })
}

const api = await cdp.eval(`({
  hasKeynoteStatus: typeof window.present?.keynoteStatus === 'function',
  noGoogleSignIn: typeof window.present?.googleSignIn !== 'function',
})`)
console.log('\n=== API ===', api)

ws.close()
const failed = results.filter((r) => !r.skip && !r.ok && !(r.name === 'keynote' && r.expectedFailure))
console.log('\n=== SUMMARY ===', JSON.stringify({ results, failed: failed.length }, null, 2))
process.exit(failed.length ? 1 : 0)
