import { chromium } from 'playwright'
import { build } from 'esbuild'
import fs from 'node:fs'
const r = await build({ entryPoints: ['tests/compositor.page.ts'], bundle: true, write: false, format: 'iife', platform: 'browser' })
const browser = await chromium.launch({ executablePath: process.env.CHROME || undefined, args: ['--no-sandbox'] })
const page = await browser.newPage()
page.on('pageerror', e => console.log('PAGEERR', e.message))
await page.setContent('<html><body></body></html>')
await page.addScriptTag({ content: r.outputFiles[0].text })
const res = await page.evaluate(() => window.run())
console.log(JSON.stringify(res.out, null, 1))
fs.mkdirSync('/tmp/shots', { recursive: true })
fs.writeFileSync('/tmp/shots/text.png', Buffer.from(res.textShot.split(',')[1], 'base64'))
fs.writeFileSync('/tmp/shots/fx.png', Buffer.from(res.sheet.split(',')[1], 'base64'))
await browser.close()
