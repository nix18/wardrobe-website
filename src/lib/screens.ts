// 截图来自应用仓库的 Robolectric 测试。状态栏底色取自水彩衣帽间头图顶部衔接色。
import type { ImageMetadata } from 'astro'
import type { Language } from './language'

const images = import.meta.glob<ImageMetadata>('../assets/screens/*/*.webp', {
  eager: true,
  import: 'default',
})

export interface Screen {
  src: ImageMetadata
  bar: string
  dark?: boolean
}

const washTop = '#FCF6F3'
const cardTop = '#FFFEFC'
const scrim = '#A9A5A7'
const eveningTop = '#211A22'

export function screensFor(language: Language) {
  const screen = (name: string, bar: string, dark = false): Screen => {
    const src = images[`../assets/screens/${language}/${name}.webp`]
    if (!src) throw new Error(`Missing ${language} app screenshot: ${name}`)
    return { src, bar, dark }
  }

  return {
    wardrobe: screen('wardrobe-light', washTop),
    detail: screen('garment-detail', cardTop),
    search: screen('search', cardTop),
    tryOn: screen('try-on', washTop),
    me: screen('me', washTop),
    drawer: screen('drawer', `linear-gradient(90deg, ${washTop} 0 76.9%, ${scrim} 76.9%)`),
    addSheet: screen('add-sheet', scrim),
    backgrounds: screen('backgrounds-light', scrim),
    wardrobeDark: screen('wardrobe-dark', eveningTop, true),
    wardrobeDynamic: screen('wardrobe-dynamic', '#EEEDF4'),
    meDark: screen('me-dark', eveningTop, true),
  }
}
