import { readdirSync, readFileSync, existsSync, statSync } from 'node:fs'
import { resolve, join, relative, sep } from 'node:path'
const root = resolve('dist')
const html = []
function walk(dir) { for (const e of readdirSync(dir, {withFileTypes:true})) {
  const p=join(dir,e.name); if(e.isDirectory()) walk(p); else if(e.name.endsWith('.html')) html.push(p)
} }
walk(root)
const errors=[]
const routeLocales = { zh: 'zh-CN', 'zh-hant': 'zh-Hant', fr: 'fr', pt: 'pt', es: 'es', de: 'de', ja: 'ja' }
for (const route of Object.keys(routeLocales)) {
  for (const page of ['', 'changelog', 'download', 'download/history', 'privacy', '404']) {
    if (!existsSync(join(root, route, page, 'index.html'))) errors.push(`Missing ${route}/${page}/`)
  }
}
const latestJsonPath = join(root, 'latest.json')
if (!existsSync(latestJsonPath)) {
  errors.push('Missing latest.json')
} else {
  try {
    const manifest = JSON.parse(readFileSync(latestJsonPath, 'utf8'))
    if (typeof manifest.version !== 'string' || !manifest.version) errors.push('latest.json: missing version')
    if (typeof manifest.sha256 !== 'string' || !/^[0-9a-f]{64}$/i.test(manifest.sha256)) errors.push('latest.json: invalid sha256')
    if (typeof manifest.apkUrl !== 'string' || !manifest.apkUrl.startsWith('https://github.com/nix18/wardrobe-website/releases/download/')) {
      errors.push('latest.json: invalid apkUrl')
    }
    const controlCharRe = /[\x00-\x09\x0b-\x1f]/
    for (const lang of ['en', 'zh', 'zh-hant', 'fr', 'pt', 'es', 'de', 'ja']) {
      if (!manifest.summaries?.[lang]) errors.push(`latest.json: missing summaries.${lang}`)
      else if (controlCharRe.test(manifest.summaries[lang])) errors.push(`latest.json: control character in summaries.${lang}`)
      if (!manifest.notes?.[lang]) errors.push(`latest.json: missing notes.${lang}`)
      else if (controlCharRe.test(manifest.notes[lang])) errors.push(`latest.json: control character in notes.${lang}`)
    }
  } catch (err) {
    errors.push(`latest.json: invalid JSON (${err.message})`)
  }
}
for (const file of html) {
  const text=readFileSync(file,'utf8')
  const locale = routeLocales[relative(root, file).split(sep)[0]] ?? 'en'
  if (!text.includes('<title>') || !text.includes(`<html lang="${locale}"`)) errors.push(`${file}: missing title/lang`)
  for (const match of text.matchAll(/(?:href|src)="([^"#]+)(?:#[^"]*)?"/g)) {
    const url=match[1].split('?')[0]
    if (!url.startsWith('/wardrobe-website/')) continue
    const path=resolve(root,decodeURIComponent(url.slice('/wardrobe-website/'.length)))
    if (!path.startsWith(root) || !existsSync(path) || statSync(path).isDirectory() && !existsSync(join(path,'index.html'))) errors.push(`${file}: broken ${url}`)
  }
}
if(errors.length) throw new Error(errors.join('\n'))
console.log(`Checked ${html.length} pages: title, language and local links/assets OK`)
