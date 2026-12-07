#!/usr/bin/env node
'use strict'

const fs = require('node:fs')
const path = require('node:path')
const { createRequire } = require('node:module')

const projectDir = __dirname
const captureUrl = process.env.CAPTURE_URL
const outputDir = path.resolve(process.env.CAPTURE_DIR || '')
const runtimeDir = path.join(process.env.HOME || '', '.local/share/omgithub-playwright')
const runtimeScriptsDir = path.join(process.env.RUNTIME_DIR || '/home/runner/work/_temp/omgithub-runtime', 'scripts')
const runtimeRequire = createRequire(path.join(runtimeDir, 'package.json'))

function failure(message, exitCode = 1) {
  const error = new Error(message)
  error.exitCode = exitCode
  return error
}

async function main() {
  if (!captureUrl || !process.env.CAPTURE_DIR) throw failure('Set CAPTURE_URL and CAPTURE_DIR.')
  let parsedUrl
  try { parsedUrl = new URL(captureUrl) } catch { throw failure('CAPTURE_URL must be an absolute HTTP(S) URL.') }
  if (!['http:', 'https:'].includes(parsedUrl.protocol)) throw failure('CAPTURE_URL must use HTTP or HTTPS.')
  if (outputDir === projectDir || outputDir.startsWith(projectDir + path.sep)) {
    throw failure('CAPTURE_DIR must be outside the project directory.')
  }

  let chromium, config, captures
  try {
    ;({ chromium } = runtimeRequire('playwright'))
    config = JSON.parse(fs.readFileSync(path.join(runtimeDir, process.platform === 'darwin' ? 'metal.json' : 'linux.json'), 'utf8'))
    captures = require(path.join(runtimeScriptsDir, 'wip-screenshots.cjs'))
  } catch (error) {
    throw failure(`Browser capture prerequisites are unavailable: ${error.message}`, 75)
  }
  if (process.platform === 'linux') {
    try { process.env.DISPLAY ||= ':' + fs.readFileSync(path.join(runtimeDir, 'display'), 'utf8').trim() } catch (error) {
      throw failure(`Browser display is unavailable: ${error.message}`, 75)
    }
  }

  try {
    fs.mkdirSync(outputDir, { recursive: true })
  } catch (error) {
    throw failure(`Cannot create CAPTURE_DIR: ${error.message}`)
  }

  captures.instrument({ chromium })
  let browser
  let exitCode = 0
  try {
    try {
      browser = await chromium.launch({ ...config.browser.launchOptions, timeout: 30000 })
    } catch (error) {
      throw failure(`Could not launch the capture browser: ${error.message}`, 75)
    }

    for (const [name, width, height] of [['desktop', 1440, 900], ['mobile', 390, 844]]) {
      let page
      try {
        page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: 1 })
        page.setDefaultTimeout(15000)
        const pageErrors = []
        const resourceErrors = []
        page.on('pageerror', error => pageErrors.push(error.message))
        page.on('response', response => {
          try {
            if (response.status() >= 400 && new URL(response.url()).origin === parsedUrl.origin) {
              resourceErrors.push(`HTTP ${response.status()} ${response.url()}`)
            }
          } catch {}
        })

        let response
        try {
          response = await page.goto(captureUrl, { waitUntil: 'load', timeout: 45000 })
        } catch (error) {
          throw failure(`Temporary navigation/browser failure at ${captureUrl}: ${error.message}`, 75)
        }
        if (!response) throw failure(`No HTTP response while opening ${captureUrl}.`, 75)
        const status = response.status()
        if (status < 200 || status >= 400) {
          const temporary = status === 408 || status === 429 || status >= 500
          throw failure(`Preview returned HTTP ${status} at ${captureUrl}.`, temporary ? 75 : 1)
        }

        try {
          await page.locator('#game').waitFor({ state: 'visible', timeout: 15000 })
          await page.locator('#menu h1').waitFor({ state: 'visible', timeout: 15000 })
          await page.locator('#newGame').waitFor({ state: 'visible', timeout: 15000 })
          await page.evaluate(() => document.fonts.ready)
        } catch (error) {
          throw failure(`The app did not render its game menu (${name}): ${error.message}`)
        }
        await page.waitForTimeout(500)
        if (pageErrors.length || resourceErrors.length) {
          throw failure(`Rendering errors (${name}): ${[...pageErrors, ...resourceErrors].join('; ')}`)
        }
        try {
          await page.screenshot({ path: path.join(outputDir, `final-${name}.png`), timeout: 30000 })
        } catch (error) {
          const code = browser.isConnected() ? 1 : 75
          throw failure(`Could not save the ${name} screenshot: ${error.message}`, code)
        }
        console.log(`Saved ${name} screenshot: ${path.join(outputDir, `final-${name}.png`)}`)
      } catch (error) {
        throw error.exitCode ? error : failure(`Capture script failed (${name}): ${error.message}`)
      } finally {
        if (page) await page.close().catch(error => console.error(`Could not close ${name} page: ${error.message}`))
      }
    }
  } catch (error) {
    console.error(error.message || error)
    exitCode = error.exitCode || 1
  } finally {
    if (browser) {
      try { await browser.close() } catch (error) {
        console.error(`Could not close capture browser: ${error.message}`)
        if (!exitCode) exitCode = 75
      }
    }
  }
  process.exitCode = exitCode
}

main().catch(error => {
  console.error(error.message || error)
  process.exitCode = error.exitCode || 1
})
