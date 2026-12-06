import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import { prepareRelease, releaseNotes } from '../scripts/changelog.mjs'

test('the configured desktop and Android versions have dated release notes',async () => {
  const changelog = await readFile(new URL('../CHANGELOG.md',import.meta.url),'utf8')
  const pkg = JSON.parse(await readFile(new URL('../package.json',import.meta.url),'utf8'))
  const gradle = await readFile(new URL('../android/app/build.gradle',import.meta.url),'utf8')
  const android = gradle.match(/^\s*versionName '([^']+)'/m)[1]
  assert.ok(releaseNotes(changelog,'v'+pkg.version))
  assert.ok(releaseNotes(changelog,'android-v'+android))
})

test('promote pending changes once and preserve historical entries and exact tags',() => {
  const oldHeading = '## [Desktop 1.0.0+license.1](https://github.com/vollero/pdf-annotator/releases/tag/v1.0.0%2Blicense.1) — 2026-01-01'
  const older = oldHeading + '\n\n- Included license notices.\n'
  const pending = '- Follow a linked note.\n- Keep the source page visible.'
  const original = '# Changelog\n\n## Unreleased\n\n'+pending+'\n\n'+older
  const tags = ['v1.1.0-rc.1','android-v0.8.0-rc.1']
  const windows = prepareRelease(original.replaceAll('\n','\r\n'), [tags[1]])
  assert.ok(windows.includes('## Unreleased\r\n\r\n## [Android'))
  assert.equal(releaseNotes(windows,tags[1]),pending)
  const result = prepareRelease(original,tags)
  assert.match(result,/## Unreleased\n\n## \[Desktop/)
  assert.ok(result.endsWith(older))
  for (const tag of tags) assert.equal(releaseNotes(result,tag),pending)
  assert.equal(releaseNotes(result,'v1.0.0+license.1'),'- Included license notices.')
  assert.throws(() => releaseNotes(result,'v1.1.0'),/found 0/)
  assert.throws(() => prepareRelease(result,tags),/already recorded/)
  assert.throws(() => prepareRelease(result,['v1.2.0']),/Unreleased/)
  assert.throws(() => releaseNotes(result+'\n'+older,'v1.0.0+license.1'),/found 2/)
  assert.throws(() => releaseNotes(oldHeading+'\n<!--\n- Add notes here.\n-->','v1.0.0+license.1'),/Add release notes/)
})
