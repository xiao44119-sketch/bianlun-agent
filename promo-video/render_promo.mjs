#!/usr/bin/env node
/**
 * 辩论 Agent · BIANLUN IC — 1920×1080 30fps 巫师暗黑金融宇宙 4线程并行渲染器
 * 模式：
 *   node render_promo.mjs --stills        # 抽帧 8 幕高光关键帧 PNG 到 stills/ 做视觉质检
 *   node render_promo.mjs --workers 4     # 4 进程并行逐帧渲染 + 封装无硬字幕纯净成片 MP4
 */
import { createRequire } from 'node:module'
import { spawn, execFileSync } from 'node:child_process'
import { mkdtemp, mkdir, readFile, writeFile, rm, copyFile } from 'node:fs/promises'
import { tmpdir, homedir } from 'node:os'
import { existsSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { once } from 'node:events'

const root = path.dirname(fileURLToPath(import.meta.url))
const require = createRequire(import.meta.url)

// 复用本机已装好的 Playwright（只读引用，零重复下载）
const pwCandidates = [
  '/Users/mlx/Desktop/IP/finn-video-v2/node_modules/playwright',
  'playwright',
]
let chromium = null
for (const c of pwCandidates) {
  try {
    chromium = require(c).chromium
    break
  } catch {}
}
if (!chromium) throw new Error('Playwright not found')

const args = {}
for (let i = 2; i < process.argv.length; i++) {
  const k = process.argv[i]
  if (k.startsWith('--')) {
    const key = k.slice(2)
    const next = process.argv[i + 1]
    if (!next || next.startsWith('--')) args[key] = true
    else { args[key] = next; i++ }
  }
}

const timeline = JSON.parse(await readFile(path.join(root, 'timeline.json'), 'utf8'))
const width = Number(args.width || timeline.width || 1920)
const height = Number(args.height || timeline.height || 1080)
const fps = Number(args.fps || timeline.fps || 30)
const duration = Number(args.duration || timeline.duration)
const workers = Number(args.workers || 4)
const htmlPath = path.join(root, 'index.html')
const audioPath = path.join(root, 'audio_master.wav')

const chromeCandidates = [
  process.env.CHROME_PATH,
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  path.join(homedir(), 'Library/Caches/ms-playwright/chromium-1243/chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing'),
  chromium.executablePath?.(),
]
const browserPath = chromeCandidates.find((v) => v && existsSync(v))
if (!browserPath) throw new Error('No Chrome/Chromium executable found')

const browser = await chromium.launch({
  executablePath: browserPath,
  headless: true,
  args: ['--disable-web-security', '--allow-file-access-from-files'],
})

async function openStagePage() {
  const p = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: 1 })
  p.on('pageerror', (e) => { throw e })
  const url = pathToFileURL(htmlPath).href + '?render=1'
  await p.goto(url, { waitUntil: 'load' })
  await p.waitForFunction(() => window.__ready === true, { timeout: 20000 })
  await p.evaluate(() => document.fonts.ready)
  return p
}

const tempDir = await mkdtemp(path.join(tmpdir(), 'bianlun-promo-'))
const encoders = []

try {
  if (args.stills) {
    const stillsDir = path.join(root, 'stills')
    await mkdir(stillsDir, { recursive: true })
    const p = await openStagePage()
    for (const sc of timeline.scenes) {
      // 在每幕高潮时刻（约 62% 处）抽帧验收；s6_veto 在 72% 处看红章砸落
      const ratio = sc.id === 's6_veto' ? 0.74 : sc.id === 's8_finale' ? 0.65 : 0.58
      const t = Math.min(duration - 0.05, sc.start + sc.duration * ratio)
      await p.evaluate((ts) => window.renderFrame(ts), t)
      const outPng = path.join(stillsDir, `${String(sc.index).padStart(2, '0')}_${sc.id}_${t.toFixed(1)}s.png`)
      await p.screenshot({ path: outPng, type: 'png' })
      console.log(`STILL_OK ${sc.id} @ ${t.toFixed(2)}s -> ${outPng}`)
    }
    await p.close()
  } else {
    const totalFrames = Math.ceil(duration * fps)
    const count = Math.min(workers, totalFrames)
    console.log(`Rendering BIANLUN Wizard Promo: ${totalFrames} frames (${duration.toFixed(2)}s), ${width}x${height} @ ${fps}fps, ${count} workers`)

    const jobs = Array.from({ length: count }, (_, i) => ({
      first: Math.floor((totalFrames * i) / count),
      last: Math.floor((totalFrames * (i + 1)) / count),
      file: path.join(tempDir, `part-${i}.mp4`),
    }))

    const tStart = Date.now()
    await Promise.all(
      jobs.map(async (job, idx) => {
        const p = await openStagePage()
        const enc = spawn(
          'ffmpeg',
          [
            '-y', '-hide_banner', '-loglevel', 'error',
            '-f', 'image2pipe', '-framerate', String(fps), '-vcodec', 'png', '-i', 'pipe:0',
            '-an', '-c:v', 'libx264', '-preset', 'fast', '-crf', '17',
            '-pix_fmt', 'yuv420p', '-threads', '2',
            job.file,
          ],
          { stdio: ['pipe', 'ignore', 'pipe'] },
        )
        encoders.push(enc)
        let errTxt = ''
        enc.stderr.on('data', (b) => { errTxt += b.toString() })
        const done = new Promise((res, rej) => {
          enc.on('error', rej)
          enc.on('close', (c) => (c === 0 ? res() : rej(new Error(errTxt || `ffmpeg exit ${c}`))))
        })
        done.catch(() => {})

        for (let f = job.first; f < job.last; f++) {
          const ts = Math.min(f / fps, duration - 0.001)
          await p.evaluate((t) => window.renderFrame(t), ts)
          const png = await p.screenshot({ type: 'png' })
          if (!enc.stdin.write(png)) await once(enc.stdin, 'drain')
          if ((f - job.first) % 150 === 0) {
            console.log(`  worker ${idx + 1}: ${f - job.first}/${job.last - job.first}`)
          }
        }
        enc.stdin.end()
        await done
        await p.close()
        console.log(`  worker ${idx + 1} finished (${job.last - job.first} frames)`)
      }),
    )

    const listFile = path.join(tempDir, 'concat.txt')
    await writeFile(listFile, jobs.map((j) => `file '${j.file.replaceAll("'", "'\\''")}'`).join('\n'))

    const silentPath = path.join(root, 'bianlun_promo_clean_silent.mp4')
    execFileSync('ffmpeg', [
      '-y', '-hide_banner', '-loglevel', 'error',
      '-f', 'concat', '-safe', '0', '-i', listFile,
      '-c:v', 'copy', '-movflags', '+faststart',
      silentPath,
    ])

    const finalPath = path.join(root, 'bianlun_promo_wizard_1080p.mp4')
    execFileSync('ffmpeg', [
      '-y', '-hide_banner', '-loglevel', 'error',
      '-i', silentPath,
      '-i', audioPath,
      '-map', '0:v:0', '-map', '1:a:0',
      '-t', String(duration),
      '-c:v', 'copy', '-c:a', 'aac', '-b:a', '256k',
      '-movflags', '+faststart',
      finalPath,
    ])

    const elapsed = ((Date.now() - tStart) / 1000).toFixed(1)
    console.log(`RENDER_COMPLETE in ${elapsed}s -> ${finalPath}`)
  }
} finally {
  for (const e of encoders) if (e.exitCode === null) e.kill()
  await browser.close()
  await rm(tempDir, { recursive: true, force: true })
}
