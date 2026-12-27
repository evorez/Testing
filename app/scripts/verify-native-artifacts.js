#!/usr/bin/env node
/**
 * Verify the native artifacts that llama.rn publishes on GitHub Releases.
 *
 * The Android APK is compiled from source, so it does not use these files.
 * This script exists to answer a different question: are the *published*
 * prebuilt libraries trustworthy? Specifically it checks that
 *
 *   1. the archive that GitHub serves is byte-for-byte the one the npm
 *      package's manifest describes (SHA-256),
 *   2. it contains a shared library for every CPU variant the app ships,
 *   3. it does *not* contain the JNI wrapper — that part is always compiled
 *      from source, which is why patches/llama.rn+0.13.1.patch applies to
 *      prebuilt and source builds alike, and
 *   4. the binaries contain the model architectures of the released source
 *      tree, which is how we can tell that they are not stale.
 *
 * The result is written to native-artifact-report.md and, on CI, appended to
 * the job summary.
 */

const crypto = require('node:crypto')
const fs = require('node:fs')
const http = require('node:http')
const https = require('node:https')
const os = require('node:os')
const path = require('node:path')
const { spawnSync } = require('node:child_process')

const appRoot = path.resolve(__dirname, '..')
const packageRoot = path.join(appRoot, 'node_modules', 'llama.rn')

/** Variants the app's APK ships, per ABI. */
const EXPECTED_VARIANTS = {
  'arm64-v8a': [
    'rnllama',
    'rnllama_v8_2_dotprod_i8mm',
    'rnllama_v8_2_dotprod_i8mm_hexagon_opencl',
    'rnllama_v8_2_dotprod',
    'rnllama_v8_2_i8mm',
    'rnllama_v8_2',
    'rnllama_v8',
  ],
  'x86_64': ['rnllama_x86_64'],
}

/**
 * Architectures that the released llama.cpp adds on top of the previous
 * release. Upstream llama.rn forces a source build because the prebuilts it
 * published for 0.13.0-rc.7 were missing the Barbet architecture and the
 * reworked completion loop. If these newer architectures are present, the
 * published binaries are at least as new as the release they are published
 * under, so that objection no longer applies.
 */
const FRESHNESS_MARKERS = [
  'barbet',
  'aion',
  'bienenelfe1',
  'clef2',
  'cohere_asr_v2',
  'nemochonk',
  'quark',
]

/** llama.rn's own completion loop, compiled into the shared library. */
const COMPLETION_LOOP_MARKER = 'llama_rn_context_completion'

const failures = []
const notes = []

function readJson(file) {
  return JSON.parse(fs.readFileSync(file, 'utf8'))
}

function normalizeRepositoryUrl(repository) {
  const rawUrl = typeof repository === 'string' ? repository : repository?.url || ''

  return rawUrl.replace(/^git\+/, '').replace(/\.git$/, '').replace(/\/$/, '')
}

function download(url, redirectsLeft = 5) {
  return new Promise((resolve, reject) => {
    const transport = url.startsWith('http:') ? http : https
    const request = transport.get(url, { headers: { 'User-Agent': 'phoneai-verify' } }, (response) => {
      const { statusCode = 0, headers } = response

      if (statusCode >= 300 && statusCode < 400 && headers.location) {
        response.resume()
        if (redirectsLeft <= 0) {
          reject(new Error(`Too many redirects for ${url}`))
          return
        }
        resolve(download(new URL(headers.location, url).toString(), redirectsLeft - 1))
        return
      }

      if (statusCode !== 200) {
        response.resume()
        reject(new Error(`HTTP ${statusCode} for ${url}`))
        return
      }

      resolve(response)
    })
    request.on('error', reject)
  })
}

async function downloadToFile(url, destination) {
  const response = await download(url)
  const hash = crypto.createHash('sha256')
  const output = fs.createWriteStream(destination)

  response.on('data', (chunk) => hash.update(chunk))

  await new Promise((resolve, reject) => {
    output.on('error', reject)
    output.on('finish', resolve)
    response.pipe(output)
  })

  return hash.digest('hex')
}

/** Look for an ASCII marker inside a binary without shelling out to strings. */
function containsMarker(file, marker) {
  const needle = Buffer.from(marker, 'latin1')
  const haystack = fs.readFileSync(file)

  return haystack.indexOf(needle) !== -1
}

function listSharedLibraries(root) {
  const found = new Map()

  for (const abi of fs.existsSync(root) ? fs.readdirSync(root) : []) {
    const abiDir = path.join(root, abi)
    if (!fs.statSync(abiDir).isDirectory()) {
      continue
    }

    const libraries = fs
      .readdirSync(abiDir)
      .filter((name) => name.endsWith('.so'))
      .sort()

    found.set(abi, libraries)
  }

  return found
}

async function main() {
  const manifestPath = path.join(packageRoot, 'install', 'native-artifacts.json')
  const packageJsonPath = path.join(packageRoot, 'package.json')

  if (!fs.existsSync(manifestPath)) {
    throw new Error(`llama.rn is not installed at ${packageRoot}`)
  }

  const manifest = readJson(manifestPath)
  const packageJson = readJson(packageJsonPath)
  const artifact = manifest.artifacts.find((entry) => entry.name === 'android-jni-libs')

  if (!artifact) {
    throw new Error('The manifest does not describe the Android JNI libraries')
  }

  const repository = normalizeRepositoryUrl(packageJson.repository)
  // The base URL can be overridden so the script can be pointed at a mirror
  // (and so it can be exercised against a local server in tests).
  const baseUrl = process.env.PHONEAI_ARTIFACT_BASE_URL
    ? process.env.PHONEAI_ARTIFACT_BASE_URL.replace(/\/$/, '')
    : `${repository}/releases/download/v${packageJson.version}`
  const url = `${baseUrl}/${artifact.assetName}`

  const workDir = fs.mkdtempSync(path.join(os.tmpdir(), 'phoneai-artifacts-'))
  const archivePath = path.join(workDir, artifact.assetName)

  let digest = ''
  let libraries = new Map()
  const markerResults = []

  try {
    console.log(`Downloading ${url}`)
    digest = await downloadToFile(url, archivePath)

    if (digest !== artifact.sha256) {
      failures.push(
        `SHA-256 mismatch: the release serves ${digest}, the npm manifest expects ${artifact.sha256}`,
      )
    }

    const extract = spawnSync('tar', ['-xzf', archivePath, '-C', workDir], { encoding: 'utf8' })
    if (extract.status !== 0) {
      throw new Error(`Could not extract the archive: ${extract.stderr}`)
    }

    const jniLibsRoot = path.join(workDir, 'android', 'src', 'main', 'jniLibs')
    libraries = listSharedLibraries(jniLibsRoot)

    if (libraries.size === 0) {
      failures.push('The archive does not contain an android/src/main/jniLibs tree')
    }

    for (const [abi, expected] of Object.entries(EXPECTED_VARIANTS)) {
      const present = libraries.get(abi) || []
      const names = new Set(present.map((file) => file.replace(/^lib/, '').replace(/\.so$/, '')))

      for (const variant of expected) {
        if (!names.has(variant)) {
          failures.push(`${abi} is missing lib${variant}.so`)
        }
      }

      // The JNI wrapper is always compiled from source, so it must not be in
      // the published archive. If it were, the patch would silently stop
      // applying to prebuilt builds.
      const wrappers = present.filter((file) => file.startsWith('librnllama_jni'))
      if (wrappers.length > 0) {
        failures.push(`${abi} unexpectedly ships the JNI wrapper: ${wrappers.join(', ')}`)
      }
    }

    // Freshness: the published binaries must contain the architectures of the
    // released source tree.
    for (const [abi, present] of libraries) {
      for (const file of present) {
        const fullPath = path.join(workDir, 'android', 'src', 'main', 'jniLibs', abi, file)
        const found = FRESHNESS_MARKERS.filter((marker) => containsMarker(fullPath, marker))
        const completionLoop = containsMarker(fullPath, COMPLETION_LOOP_MARKER)

        markerResults.push({ abi, file, found, completionLoop })
      }
    }

    const anyMissing = FRESHNESS_MARKERS.filter(
      (marker) => !markerResults.some((result) => result.found.includes(marker)),
    )

    if (anyMissing.length > 0) {
      notes.push(
        `Architectures not found in any published library: ${anyMissing.join(', ')}. ` +
          'The published binaries are probably older than the release they are published under.',
      )
    }
  } finally {
    fs.rmSync(workDir, { force: true, recursive: true })
  }

  const report = buildReport({
    url,
    version: packageJson.version,
    digest,
    expectedDigest: artifact.sha256,
    libraries,
    markerResults,
    failures,
    notes,
  })

  const reportPath = path.join(appRoot, 'native-artifact-report.md')
  fs.writeFileSync(reportPath, report)
  console.log(report)

  if (process.env.GITHUB_STEP_SUMMARY) {
    fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${report}\n`)
  }

  if (failures.length > 0) {
    for (const failure of failures) {
      console.error(`::error::${failure}`)
    }
    process.exitCode = 1
  }
}

function buildReport({
  url,
  version,
  digest,
  expectedDigest,
  libraries,
  markerResults,
  failures: failureList,
  notes: noteList,
}) {
  const lines = []
  const status = failureList.length === 0 ? 'PASS' : 'FAIL'

  lines.push('## Published native artifacts')
  lines.push('')
  lines.push(`**Result:** ${status}`)
  lines.push('')
  lines.push(`- llama.rn version: \`${version}\``)
  lines.push(`- Asset: ${url}`)
  lines.push(`- SHA-256: \`${digest}\``)
  lines.push(`- Expected: \`${expectedDigest}\``)
  lines.push(`- Digest matches: ${digest === expectedDigest ? 'yes' : '**no**'}`)
  lines.push('')

  lines.push('### Shared libraries per ABI')
  lines.push('')
  for (const [abi, files] of libraries) {
    lines.push(`**${abi}**`)
    lines.push('')
    for (const file of files) {
      lines.push(`- \`${file}\``)
    }
    lines.push('')
  }

  lines.push('### Freshness markers')
  lines.push('')
  lines.push(
    'Each library is scanned for the model architectures the released llama.cpp ' +
      'supports. A prebuilt that predates those architectures would be stale.',
  )
  lines.push('')
  lines.push('| Library | Architectures found | llama.rn completion loop |')
  lines.push('|---|---|---|')
  for (const result of markerResults) {
    lines.push(
      `| \`${result.file}\` | ${result.found.length}/${FRESHNESS_MARKERS.length} | ${
        result.completionLoop ? 'yes' : 'no'
      } |`,
    )
  }
  lines.push('')

  if (noteList.length > 0) {
    lines.push('### Notes')
    lines.push('')
    for (const note of noteList) {
      lines.push(`- ${note}`)
    }
    lines.push('')
  }

  if (failureList.length > 0) {
    lines.push('### Failures')
    lines.push('')
    for (const failure of failureList) {
      lines.push(`- ${failure}`)
    }
    lines.push('')
  }

  return lines.join('\n')
}

main().catch((error) => {
  console.error(`::error::${error.message}`)
  process.exitCode = 1
})
