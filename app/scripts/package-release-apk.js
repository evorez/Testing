#!/usr/bin/env node
/**
 * Give the local release APK the same name and checksum as the CI release.
 * Run after `./gradlew assembleRelease` from app/android.
 */

const crypto = require('node:crypto')
const fs = require('node:fs')
const path = require('node:path')

const appRoot = path.resolve(__dirname, '..')
const { version } = require('../package.json')
const outputDir = path.join(appRoot, 'android/app/build/outputs/apk/release')
const releaseName = `Evorez-Ai-v${version}-arm64-v8a.apk`

function packageReleaseApk() {
  if (!fs.existsSync(outputDir)) {
    throw new Error(`Release APK directory does not exist: ${outputDir}`)
  }

  const apks = fs
    .readdirSync(outputDir)
    .filter(name => name.endsWith('.apk'))
    .sort()
  if (apks.length !== 1) {
    throw new Error(`Expected exactly one release APK, found ${apks.length}`)
  }

  const apkPath = path.join(outputDir, apks[0])
  const releasePath = path.join(outputDir, releaseName)
  if (apks[0] !== releaseName) {
    fs.renameSync(apkPath, releasePath)
  }

  const sha256 = crypto
    .createHash('sha256')
    .update(fs.readFileSync(releasePath))
    .digest('hex')
  fs.writeFileSync(
    path.join(outputDir, 'SHA256SUMS.txt'),
    `${sha256}  ${releaseName}\n`,
  )
  console.log(`Packaged ${releasePath}`)
  console.log(`Wrote ${path.join(outputDir, 'SHA256SUMS.txt')}`)
}

if (require.main === module) {
  try {
    packageReleaseApk()
  } catch (error) {
    console.error(error.message)
    process.exit(1)
  }
}

module.exports = { packageReleaseApk, releaseName }
