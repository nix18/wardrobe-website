import type { APIRoute } from 'astro'
import { languages, type Language } from '../lib/language'
import { downloadUrl, isoDate, latest, releaseSummary, releaseUrl } from '../lib/releases'

const rawLocalizedNotes = import.meta.glob<string>('../data/releases/*/v*.md', {
  eager: true,
  query: '?raw',
  import: 'default',
})

function trimMarkdown(raw: string | undefined): string {
  return (raw ?? '').replace(/\r\n/g, '\n').trim()
}

export const GET: APIRoute = async () => {
  const release = await latest()
  const version = release.data.version
  const allLanguages = Object.keys(languages) as Language[]

  const summaries: Record<string, string> = {}
  const notes: Record<string, string> = {}
  const zhBody = trimMarkdown(release.body)
  const enBody = trimMarkdown(rawLocalizedNotes[`../data/releases/en/v${version}.md`])

  for (const lang of allLanguages) {
    summaries[lang] = releaseSummary(release, lang)
    if (lang === 'zh') {
      notes[lang] = zhBody || release.data.summary
    } else {
      const localized = trimMarkdown(rawLocalizedNotes[`../data/releases/${lang}/v${version}.md`])
      notes[lang] = localized || enBody || zhBody || summaries[lang]
    }
  }

  const payload = {
    version,
    date: isoDate(release.data.date),
    size: release.data.size,
    sha256: release.data.sha256,
    apkUrl: downloadUrl(version),
    releaseUrl: releaseUrl(version),
    summaries,
    notes,
  }

  return new Response(JSON.stringify(payload, null, 2) + '\n', {
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
    },
  })
}
