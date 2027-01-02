import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { zipSync } from 'fflate'

// Include only the Xcode inputs. Never bundle signing files, user schemes or DerivedData.
const files = {}
function include(path) {
  files['Climb/' + path] = readFileSync(join('ios', path))
}

function includeAssets(directory) {
  for (const entry of readdirSync(join('ios', directory), { withFileTypes: true })) {
    if (entry.name.startsWith('.')) continue
    const path = directory + '/' + entry.name
    if (entry.isDirectory()) includeAssets(path)
    if (entry.isFile() && /\.(?:png|jpg|js|html|css|txt|woff2?|svg|json|webmanifest)$/.test(path)) include(path)
  }
}

for (const path of [
  'README.md', 'Checks/DepthGridTests.swift', 'Checks/verify.sh',
  'Climb.xcodeproj/project.pbxproj', 'Climb.xcodeproj/xcshareddata/xcschemes/Climb.xcscheme',
  'Climb/AppDelegate.swift', 'Climb/CameraViewController.swift', 'Climb/DepthCapture.swift',
  'Climb/DepthGrid.swift', 'Climb/HealthReader.swift', 'Climb/Health.xcconfig',
  'Climb/Climb.entitlements', 'Climb/Info.plist',
]) include(path)
includeAssets('Climb/Assets.xcassets')
includeAssets('Climb/Web')

const html = files['Climb/Climb/Web/index.html'].toString('utf8')
for (const [, path] of html.matchAll(/(?:href|src)="\/([^"]+)"/g)) {
  if (!files['Climb/Climb/Web/' + path]) throw new Error('Missing bundled asset ' + path)
}
const output = 'ios/build/Climb-iPhone.zip'
mkdirSync('ios/build', { recursive: true })
writeFileSync(output, zipSync(files, { level: 6 }))
console.log('Packaged ' + Object.keys(files).length + ' files in ' + output)
