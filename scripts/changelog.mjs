import { readFile, rename, rm, writeFile } from 'node:fs/promises'
import { randomUUID } from 'node:crypto'
import { pathToFileURL } from 'node:url'

const releaseUrl = 'https://github.com/vollero/pdf-annotator/releases/tag/'
const tagPattern = /^(android-)?v(\d+\.\d+\.\d+(?:-[\da-zA-Z.-]+)?(?:\+[\da-zA-Z.-]+)?)$/

function releaseLink(tag) {
  const match = tagPattern.exec(tag)
  if (!match) throw Error('Expected a desktop or Android release tag, got ' + tag)
  return '[' + (match[1] ? 'Android' : 'Desktop') + ' ' + match[2] + '](' + releaseUrl + encodeURIComponent(tag) + ')'
}

function matchingEntries(changelog, tag) {
  const link = releaseLink(tag)
  return changelog.split(/^## /m).slice(1).filter(section => section.split(/\r?\n/, 1)[0].includes(link))
}

function hasChanges(body) {
  return /^- \S/m.test(body.replace(/<!--[\s\S]*?-->/g, ''))
}

export function releaseNotes(changelog, tag) {
  const matches = matchingEntries(changelog, tag)
  if (matches.length !== 1) throw Error('Expected one changelog entry for ' + tag + ', found ' + matches.length)
  const [heading, ...lines] = matches[0].split(/\r?\n/)
  if (!/ — \d{4}-\d{2}-\d{2}$/.test(heading)) throw Error('Add the UTC release date for ' + tag)
  const body = lines.join('\n').trim()
  if (!hasChanges(body)) throw Error('Add release notes to CHANGELOG.md for ' + tag)
  return body
}

export function prepareRelease(changelog, tags) {
  if (tags.length < 1 || tags.length > 2 || new Set(tags.map(tag => tag.startsWith('android-'))).size !== tags.length) {
    throw Error('Use one release tag per platform')
  }
  for (const tag of tags) {
    if (matchingEntries(changelog,tag).length) throw Error('Release already recorded: ' + tag)
  }
  const pending = changelog.split(/^## /m).slice(1).filter(section => /^Unreleased\r?\n/.test(section))
  if (pending.length !== 1 || !hasChanges(pending[0])) throw Error('Add the changes under ## Unreleased before preparing a release')
  const today = new Date().toISOString().slice(0, 10)
  const heading = '## ' + tags.map(releaseLink).join(' · ') + ' — ' + today
  const newline = changelog.includes('\r\n') ? '\r\n' : '\n'
  return changelog.replace(/^## Unreleased$/m, () => '## Unreleased' + newline + newline + heading)
}

// Run from the repository root. CI only reads the changelog.
async function main() {
  const [command, ...tags] = process.argv.slice(2)
  const file = 'CHANGELOG.md'
  const original = await readFile(file, 'utf8')
  if (command === 'notes' && tags.length === 1) {
    console.log(releaseNotes(original,tags[0]))
    return
  }
  if (command !== 'prepare') throw Error('Usage: node scripts/changelog.mjs notes TAG | prepare TAG [COMPANION_TAG]')
  const next = prepareRelease(original,tags)
  const temporary = file + '.' + randomUUID() + '.tmp'
  try {
    await writeFile(temporary, next, {flag:'wx'})
    await rename(temporary, file)
  } finally {
    await rm(temporary, {force:true})
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch(error => {
    console.error(error.message)
    process.exitCode = 1
  })
}
