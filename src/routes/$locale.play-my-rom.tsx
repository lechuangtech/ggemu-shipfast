import { createFileRoute } from '@tanstack/react-router'
import { useRef, useState } from 'react'

import { SiteLayout } from '#/components/site-layout'
import { LocalGamePlayer } from '#/components/local-game-player'
import { normalizeLocale } from '#/lib/i18n'
import type { Locale } from '#/lib/ggemu'
import { getLocalizedSeoLinks, getSeoOrigin } from '#/lib/seo'

// Play a ROM file from the visitor's own device. The file is read into a
// handed to our self-hosted EmulatorJS player as a File; nothing is
// uploaded anywhere. This replaces the old GGEMU iframe embed so the page
// works offline of GGEMU and gets PhonePad support for free.

type PlatformOption = {
  core: string
  label: Record<Locale, string>
  extensions: string[]
}

const PLATFORMS: PlatformOption[] = [
  { core: 'nes', label: { 'zh-CN': 'FC / NES', en: 'NES', ja: 'ファミコン' }, extensions: ['nes', 'fds', 'unf', 'unif'] },
  { core: 'snes', label: { 'zh-CN': 'SFC / SNES', en: 'SNES', ja: 'スーパーファミコン' }, extensions: ['sfc', 'smc', 'fig', 'swc'] },
  { core: 'gb', label: { 'zh-CN': 'Game Boy / Color', en: 'Game Boy / Color', ja: 'ゲームボーイ / カラー' }, extensions: ['gb', 'gbc'] },
  { core: 'gba', label: { 'zh-CN': 'Game Boy Advance', en: 'Game Boy Advance', ja: 'ゲームボーイアドバンス' }, extensions: ['gba'] },
  { core: 'nds', label: { 'zh-CN': 'Nintendo DS', en: 'Nintendo DS', ja: 'ニンテンドーDS' }, extensions: ['nds'] },
  { core: 'n64', label: { 'zh-CN': 'Nintendo 64', en: 'Nintendo 64', ja: 'ニンテンドウ64' }, extensions: ['n64', 'z64', 'v64'] },
  { core: 'segaMD', label: { 'zh-CN': '世嘉 MD / Genesis', en: 'Genesis / Mega Drive', ja: 'メガドライブ' }, extensions: ['md', 'gen', 'smd', 'bin'] },
  { core: 'segaMS', label: { 'zh-CN': '世嘉 Master System', en: 'Master System', ja: 'マスターシステム' }, extensions: ['sms'] },
  { core: 'segaGG', label: { 'zh-CN': '世嘉 Game Gear', en: 'Game Gear', ja: 'ゲームギア' }, extensions: ['gg'] },
  { core: 'pce', label: { 'zh-CN': 'PC Engine', en: 'PC Engine', ja: 'PCエンジン' }, extensions: ['pce'] },
  { core: 'arcade', label: { 'zh-CN': '街机 (FBNeo zip)', en: 'Arcade (FBNeo zip)', ja: 'アーケード (FBNeo zip)' }, extensions: ['zip'] },
]

const ACCEPT = PLATFORMS.flatMap((platform) =>
  platform.extensions.map((ext) => `.${ext}`),
).join(',')

function coreForFileName(fileName: string): string | undefined {
  const ext = fileName.split('.').pop()?.toLowerCase()
  if (!ext) return undefined
  return PLATFORMS.find((platform) => platform.extensions.includes(ext))?.core
}

type Copy = {
  title: string
  intro: string
  dropHint: string
  choose: string
  platform: string
  start: string
  change: string
  unsupported: string
  privacy: string
  formats: string
}

const copy: Record<Locale, Copy> = {
  'zh-CN': {
    title: '玩我自己的 ROM',
    intro: '把你设备里的 ROM 文件拖进来，直接在浏览器里玩。',
    dropHint: '拖放 ROM 文件到这里，或',
    choose: '选择文件',
    platform: '平台',
    start: '开始游戏',
    change: '换一个文件',
    unsupported: '认不出这个文件的格式，请手动选平台，或换一个文件。',
    privacy: '文件只在你的浏览器里运行，不会上传到任何服务器。',
    formats: '支持 FC、SFC、GB/GBC、GBA、NDS、N64、世嘉 MD/MS/GG、PC Engine 和街机 FBNeo 的 zip 包。',
  },
  en: {
    title: 'Play My ROM',
    intro: 'Drop a ROM file from your device and play it right in the browser.',
    dropHint: 'Drag & drop a ROM file here, or',
    choose: 'Choose a file',
    platform: 'Platform',
    start: 'Start game',
    change: 'Pick another file',
    unsupported: 'Could not recognize this file. Pick the platform manually, or choose another file.',
    privacy: 'The file runs only in your browser and is never uploaded anywhere.',
    formats: 'Supports NES, SNES, GB/GBC, GBA, NDS, N64, Genesis/Master System/Game Gear, PC Engine and FBNeo arcade zips.',
  },
  ja: {
    title: '自分のROMで遊ぶ',
    intro: 'デバイス内のROMファイルをドロップして、ブラウザでそのまま遊べます。',
    dropHint: 'ROMファイルをここにドラッグ＆ドロップ、または',
    choose: 'ファイルを選ぶ',
    platform: 'プラットフォーム',
    start: 'ゲーム開始',
    change: '別のファイルを選ぶ',
    unsupported: 'このファイル形式を認識できません。プラットフォームを手動で選ぶか、別のファイルを選んでください。',
    privacy: 'ファイルはブラウザ内でのみ実行され、どこにもアップロードされません。',
    formats: 'ファミコン、スーパーファミコン、GB/GBC、GBA、NDS、N64、メガドライブ/MS/GG、PCエンジン、FBNeoアーケードzipに対応。',
  },
}

export const Route = createFileRoute('/$locale/play-my-rom')({
  loader: () => getSeoOrigin(),
  head: ({ loaderData, params }) => ({
    links: loaderData
      ? getLocalizedSeoLinks({
          locale: normalizeLocale(params.locale),
          origin: loaderData,
          path: '/play-my-rom',
        })
      : undefined,
    meta: [
      { title: 'Play My ROM' },
      {
        name: 'description',
        content: 'Load and play your own ROM file locally in your browser.',
      },
    ],
  }),
  component: PlayMyRomPage,
})

function PlayMyRomPage() {
  const { locale } = Route.useParams()
  const lang = normalizeLocale(locale)
  const t = copy[lang]
  const inputRef = useRef<HTMLInputElement>(null)
  const [file, setFile] = useState<File | null>(null)
  const [core, setCore] = useState<string>('')
  const [playing, setPlaying] = useState<{ file: File; core: string; name: string } | null>(null)
  const [dragging, setDragging] = useState(false)

  function pickFile(next: File | undefined) {
    if (!next) return
    setFile(next)
    setCore(coreForFileName(next.name) ?? '')
    setPlaying(null)
  }

  function start() {
    if (!file || !core) return
    // Pass the File itself, not a blob URL: EmulatorJS keeps the file
    // name, which FBNeo needs to identify arcade romsets.
    setPlaying({
      file,
      core,
      name: file.name.replace(/\.[^.]+$/, ''),
    })
  }

  return (
    <SiteLayout locale={lang}>
      <section className="mx-auto flex min-h-[calc(100dvh-4rem)] max-w-7xl flex-col px-4 py-6 sm:px-6 lg:px-8">
        <h1 className="text-2xl font-bold">{t.title}</h1>
        <p className="mt-1 text-sm opacity-70">{t.intro}</p>

        {playing ? (
          <>
            <LocalGamePlayer
              className="mt-4 min-h-[60dvh] flex-1 rounded-lg border border-base-300"
              core={playing.core}
              gameName={playing.name}
              key={`${playing.file.name}-${playing.file.size}-${playing.file.lastModified}`}
              locale={lang}
              romUrl={playing.file}
            />
            <div className="mt-3 flex items-center gap-3 text-sm">
              <span className="truncate opacity-70">{file?.name}</span>
              <button
                className="btn btn-ghost btn-sm"
                onClick={() => {
                  setPlaying(null)
                  setFile(null)
                }}
                type="button"
              >
                {t.change}
              </button>
            </div>
          </>
        ) : (
          <div
            className={`mt-4 grid flex-1 place-items-center rounded-lg border-2 border-dashed p-6 text-center transition-colors ${
              dragging ? 'border-primary bg-primary/10' : 'border-base-300'
            }`}
            onDragLeave={() => setDragging(false)}
            onDragOver={(event) => {
              event.preventDefault()
              setDragging(true)
            }}
            onDrop={(event) => {
              event.preventDefault()
              setDragging(false)
              pickFile(event.dataTransfer.files?.[0])
            }}
          >
            <div className="max-w-md">
              <i className="ri-upload-cloud-2-line text-5xl opacity-50" aria-hidden="true" />
              <p className="mt-3">
                {t.dropHint}{' '}
                <button
                  className="btn btn-primary btn-sm"
                  onClick={() => inputRef.current?.click()}
                  type="button"
                >
                  {t.choose}
                </button>
              </p>
              <input
                accept={ACCEPT}
                className="hidden"
                onChange={(event) => pickFile(event.target.files?.[0])}
                ref={inputRef}
                type="file"
              />
              {file ? (
                <div className="mt-5 space-y-3">
                  <p className="truncate font-medium">{file.name}</p>
                  {!core ? <p className="text-sm text-warning">{t.unsupported}</p> : null}
                  <label className="form-control">
                    <span className="label-text mb-1">{t.platform}</span>
                    <select
                      className="select select-bordered w-full"
                      onChange={(event) => setCore(event.target.value)}
                      value={core}
                    >
                      <option disabled value="">
                        —
                      </option>
                      {PLATFORMS.map((platform) => (
                        <option key={platform.core} value={platform.core}>
                          {platform.label[lang]}
                        </option>
                      ))}
                    </select>
                  </label>
                  <button
                    className="btn btn-primary w-full"
                    disabled={!core}
                    onClick={start}
                    type="button"
                  >
                    {t.start}
                  </button>
                </div>
              ) : null}
              <p className="mt-5 text-xs opacity-60">{t.formats}</p>
              <p className="mt-1 text-xs opacity-60">{t.privacy}</p>
            </div>
          </div>
        )}
      </section>
    </SiteLayout>
  )
}
