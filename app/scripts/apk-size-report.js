#!/usr/bin/env node
/**
 * Report what an APK is made of, as Markdown.
 *
 * The release APK is over 100 MB and most of that is native code, so the
 * question "why is it so big?" is worth answering from the artifact itself
 * rather than from memory. The report is attached to the release and printed
 * in the release notes, so it can be read without downloading the APK.
 *
 * Usage: node scripts/apk-size-report.js <path-to.apk>
 */

const fs = require('node:fs')
const path = require('node:path')
const { execFileSync } = require('node:child_process')

const MIB = 1024 * 1024

/** Format a byte count the way the report shows it. */
function formatSize(bytes) {
  if (bytes >= MIB) return `${(bytes / MIB).toFixed(1)} MiB`
  if (bytes >= 1024) return `${(bytes / 1024).toFixed(0)} KiB`
  return `${bytes} B`
}

/**
 * Parse the output of `unzip -l`.
 *
 * Each entry is "Length  Date  Time  Name". The listing ends with a summary
 * line ("111000000  12-27-26 16:16  246 files") that has no file name, and
 * that line is skipped.
 *
 * @param {string} listing raw `unzip -l` output
 * @returns {{name: string, size: number}[]} entries, largest first
 */
function parseListing(listing) {
  const entries = []
  for (const line of listing.split('\n')) {
    const match = line.match(/^\s*(\d+)\s+\S+\s+\S+\s+(.+?)\s*$/)
    if (!match) continue
    const size = Number(match[1])
    const name = match[2]
    if (/^\d+\s+files?$/.test(name)) continue
    if (!name || !Number.isFinite(size)) continue
    entries.push({ name, size })
  }
  entries.sort((a, b) => b.size - a.size)
  return entries
}

/**
 * Group the entries into the areas that make up the APK.
 *
 * @param {{name: string, size: number}[]} entries
 * @returns {{label: string, size: number, note: string}[]} areas, largest first
 */
function groupAreas(entries) {
  const areas = new Map()
  const add = (label, size, note) => {
    const existing = areas.get(label)
    if (existing) {
      existing.size += size
      return
    }
    areas.set(label, { label, size, note })
  }

  for (const { name, size } of entries) {
    if (/^lib\/.*librnllama_jni.*\.so$/.test(name)) {
      add('llama.rn JNI wrappers', size, 'the Java/Kotlin bridge')
    } else if (/^lib\/.*librnllama.*\.so$/.test(name)) {
      add('llama.cpp engine', size, 'one copy per CPU variant and ABI')
    } else if (name.startsWith('lib/')) {
      add('React Native runtime', size, 'and the other native libraries')
    } else if (/^classes[0-9]*\.dex$/.test(name)) {
      add('Java/Kotlin bytecode', size, 'classes.dex')
    } else if (name.startsWith('assets/ggml-hexagon/')) {
      add('Hexagon DSP libraries', size, 'unused by a CPU-only build')
    } else if (name.endsWith('.bundle')) {
      add('JavaScript bundle', size, 'the app code')
    } else {
      add('Other assets and resources', size, '')
    }
  }

  return [...areas.values()].sort((a, b) => b.size - a.size)
}

/**
 * Build the Markdown report.
 *
 * @param {{name: string, size: number}[]} entries
 * @param {number} compressedSize size of the APK file itself
 * @returns {string} Markdown
 */
function buildReport(entries, compressedSize) {
  const uncompressed = entries.reduce((sum, entry) => sum + entry.size, 0)
  const areas = groupAreas(entries)

  const lines = []
  lines.push('#### Size breakdown')
  lines.push('')
  lines.push(`- Download size: ${formatSize(compressedSize)}`)
  lines.push(`- Uncompressed content: ${formatSize(uncompressed)}`)
  lines.push('')
  lines.push('| Area | Size |')
  lines.push('|---|---|')
  for (const area of areas) {
    const note = area.note ? ` — ${area.note}` : ''
    lines.push(`| ${area.label}${note} | ${formatSize(area.size)} |`)
  }
  lines.push('')
  lines.push('#### Largest files')
  lines.push('')
  lines.push('| File | Size |')
  lines.push('|---|---|')
  const files = entries
    .filter(entry => entry.size > 0 && !entry.name.endsWith('/'))
    .slice(0, 12)
  for (const entry of files) {
    lines.push(`| \`${entry.name}\` | ${formatSize(entry.size)} |`)
  }
  lines.push('')
  lines.push(
    'The size is the llama.cpp engine and the React Native runtime, each ' +
      'built once per CPU variant and per ABI. No model is bundled with the ' +
      'app: the models come from HuggingFace on first run.',
  )
  lines.push('')

  return lines.join('\n')
}

function main() {
  const apk = process.argv[2]
  if (!apk) {
    console.error('Usage: node scripts/apk-size-report.js <path-to.apk>')
    process.exit(2)
  }

  const listing = execFileSync('unzip', ['-l', apk], {
    encoding: 'utf8',
    maxBuffer: 32 * MIB,
  })
  const entries = parseListing(listing)
  if (entries.length === 0) {
    console.error(`No files found in ${path.basename(apk)}`)
    process.exit(1)
  }

  const compressedSize = fs.statSync(apk).size
  process.stdout.write(buildReport(entries, compressedSize))
}

if (require.main === module) main()

module.exports = { parseListing, groupAreas, buildReport, formatSize }
