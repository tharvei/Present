/**
 * Clear macOS xattrs / AppleDouble files that break codesign
 * ("resource fork, Finder information, or similar detritus not allowed").
 */
const { execFileSync } = require('node:child_process')
const fs = require('node:fs')
const path = require('node:path')

function stripApp(appPath) {
  if (!appPath || !fs.existsSync(appPath)) return
  try {
    execFileSync('xattr', ['-cr', appPath], { stdio: 'inherit' })
  } catch {
    // continue — some attrs may be immutable; try per-file
  }
  // Remove AppleDouble / resource-fork sidecars
  execFileSync(
    'find',
    [appPath, '-name', '._*', '-delete'],
    { stdio: 'inherit' },
  )
  // Sequoia provenance can remain; delete explicitly where possible
  try {
    execFileSync(
      'find',
      [appPath, '-exec', 'xattr', '-d', 'com.apple.provenance', '{}', ';'],
      { stdio: 'pipe' },
    )
  } catch {
    // ignore missing attr errors
  }
  console.log('[xattr] stripped:', appPath)
}

exports.stripApp = stripApp

exports.default = async function afterPack(context) {
  if (context.electronPlatformName !== 'darwin') return
  const appName = context.packager.appInfo.productFilename
  stripApp(path.join(context.appOutDir, `${appName}.app`))
}

/** electron-builder beforeSign — runs immediately before codesign. */
exports.beforeSign = async function beforeSign(context) {
  const appPath = context.appOutDir
    ? path.join(context.appOutDir, `${context.packager.appInfo.productFilename}.app`)
    : null
  // beforeSign context shape varies; also accept packager path
  const candidate =
    appPath ||
    context?.packager?.getTempResourcesReady?.() ||
    null
  if (candidate && fs.existsSync(String(candidate))) {
    stripApp(String(candidate))
    return
  }
  // Fallback: common out dir
  const fallback = path.join(
    context.packager?.projectDir || process.cwd(),
    'release',
    'mac-arm64',
    `${context.packager?.appInfo?.productFilename || 'Present'}.app`,
  )
  if (fs.existsSync(fallback)) stripApp(fallback)
}
