import { useEffect, useRef, useState } from 'react'

import type { Locale } from '#/lib/ggemu'
import { PhonePadHost } from '#/components/phone-pad-host'
import { trackGameEvent } from '#/lib/analytics'

declare global {
  interface Window {
    EJS_player?: string
    EJS_core?: string
    EJS_gameUrl?: string | File
    EJS_gameName?: string
    EJS_ready?: () => void
    EJS_onGameStart?: () => void
    // EmulatorJS 4.2.x's loader reads the all-lowercase EJS_pathtodata;
    // set both spellings or the runtime files resolve to wrong paths.
    EJS_pathtodata?: string
    EJS_pathToData?: string
    EJS_startOnLoaded?: boolean
    EJS_language?: string
    EJS_backgroundColor?: string
    EJS_emulator?: { destroy?: () => void }
  }
}

// Self-hosted EmulatorJS runtime (public/emu-data), served from our own
// site; ROM files come from our R2 bucket (roms.1231533.com).
const DATA_PATH = '/emu-data/'

function formatPercent(loaded: number, total: number | null): string {
  if (!total) return ''
  return `${((loaded / total) * 100).toFixed(1)}%`
}

function formatMB(bytes: number): string {
  return `${(bytes / 1048576).toFixed(1)} MB`
}

// Fetch a file with byte-level progress. The ROM is the big download on a
// play page (up to tens of MB on a phone network), so we download it
// ourselves instead of letting EmulatorJS fetch it behind its own small
// spinner — that is what lets us show a GGEMU-style bottom progress bar
// with a real percentage. The downloaded bytes are handed to EmulatorJS
// as a File carrying the original file name: a blob URL loses the name
// and FBNeo then fails with "Romset is unknown" (verified 2026-12-25).
async function downloadWithProgress(
  url: string,
  signal: AbortSignal,
  onProgress: (loaded: number, total: number | null) => void,
): Promise<Blob> {
  const response = await fetch(url, { signal })
  if (!response.ok || !response.body) {
    throw new Error(`ROM download failed: ${response.status}`)
  }
  const totalHeader = response.headers.get('content-length')
  const total = totalHeader ? Number.parseInt(totalHeader, 10) : null
  const reader = response.body.getReader()
  const chunks: Array<Uint8Array> = []
  let loaded = 0
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    chunks.push(value)
    loaded += value.byteLength
    onProgress(loaded, Number.isFinite(total ?? Number.NaN) ? total : null)
  }
  return new Blob(chunks as Array<BlobPart>, { type: 'application/octet-stream' })
}

type LoadPhase = 'downloading' | 'starting'

type PlayerCopy = {
  downloading: string
  starting: string
  tapHint: string
  errorTitle: string
  errorBody: string
  retry: string
  fullscreen: string
  exitFullscreen: string
}

const copy: Record<Locale, PlayerCopy> = {
  'zh-CN': {
    downloading: '正在下载游戏文件…',
    starting: '正在启动模拟器…',
    tapHint: '加载完成后，点一下画面开始游戏',
    errorTitle: '本地模拟器加载失败',
    errorBody: '模拟器文件没能加载出来，多半是网络中断，请重试。',
    retry: '重新加载',
    fullscreen: '全屏',
    exitFullscreen: '退出全屏',
  },
  en: {
    downloading: 'Downloading game files…',
    starting: 'Starting the emulator…',
    tapHint: 'When loading finishes, tap the screen to start',
    errorTitle: 'Local emulator failed to load',
    errorBody: 'The emulator files could not be loaded, most likely a network issue. Please retry.',
    retry: 'Reload player',
    fullscreen: 'Fullscreen',
    exitFullscreen: 'Exit fullscreen',
  },
  ja: {
    downloading: 'ゲームファイルをダウンロード中…',
    starting: 'エミュレータを起動中…',
    tapHint: '読み込みが終わったら、画面をタップして開始',
    errorTitle: 'ローカルエミュレータの読み込みに失敗しました',
    errorBody: 'エミュレータファイルを読み込めませんでした。ネットワークの問題の可能性があります。再試行してください。',
    retry: '再読み込み',
    fullscreen: '全画面',
    exitFullscreen: '全画面を終了',
  },
}

type Props = {
  // A File keeps its name inside EmulatorJS, which FBNeo needs to
  // identify arcade romsets (kof97.zip); a blob URL loses the name.
  romUrl: string | File
  core: string
  gameName: string
  locale: Locale
  gameId?: string
  className?: string
}

export function LocalGamePlayer({
  romUrl,
  core,
  gameName,
  locale,
  gameId,
  className = '',
}: Props) {
  const shellRef = useRef<HTMLDivElement>(null)
  const [attempt, setAttempt] = useState(0)
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading')
  const [phase, setPhase] = useState<LoadPhase>('downloading')
  const [progress, setProgress] = useState<{ loaded: number; total: number | null }>({
    loaded: 0,
    total: null,
  })
  const [showTapHint, setShowTapHint] = useState(false)
  const [isFullscreen, setIsFullscreen] = useState(false)
  const t = copy[locale]
  const eventParams = { game_id: gameId, locale, player_type: 'game' as const, player: 'local' }

  useEffect(() => {
    setStatus('loading')
    setPhase(romUrl instanceof File ? 'starting' : 'downloading')
    setProgress({ loaded: 0, total: null })
    setShowTapHint(false)
    const abort = new AbortController()
    let script: HTMLScriptElement | null = null
    let cancelled = false

    async function start() {
      // A File (play-my-rom) is already on the device: no download, hand
      // it over as-is so its name survives for romset identification.
      let romFile: File
      if (romUrl instanceof File) {
        romFile = romUrl
      } else {
        let romBlob: Blob
        try {
          romBlob = await downloadWithProgress(romUrl, abort.signal, (loaded, total) => {
            if (!cancelled) setProgress({ loaded, total })
          })
        } catch (error) {
          if (cancelled || (error instanceof DOMException && error.name === 'AbortError')) return
          setStatus('error')
          trackGameEvent('game_start_error', { ...eventParams, error_reason: 'rom_download_failed' })
          return
        }
        if (cancelled) return
        const fileName =
          new URL(romUrl, window.location.href).pathname.split('/').pop() || 'rom.zip'
        romFile = new File([romBlob], fileName, { type: 'application/octet-stream' })
      }
      setPhase('starting')
      window.EJS_player = '#local-game'
      window.EJS_core = core
      window.EJS_gameUrl = romFile
      window.EJS_gameName = gameName
      window.EJS_pathtodata = DATA_PATH
      window.EJS_pathToData = DATA_PATH
      window.EJS_startOnLoaded = true
      window.EJS_language = locale === 'zh-CN' ? 'zh-CN' : 'en-US'
      window.EJS_backgroundColor = '#000000'
      // EmulatorJS fires "ready" when its start screen is up and "start"
      // when emulation actually begins. Encrypted arcade ROMs can sit on
      // a black screen between the two (decryption + core init), and the
      // start screen itself waits for a tap when autoplay is blocked —
      // show our own hint for that gap so the black screen explains
      // itself. The hint never intercepts the tap (pointer-events-none).
      window.EJS_ready = () => setShowTapHint(true)
      window.EJS_onGameStart = () => setShowTapHint(false)

      script = document.createElement('script')
      script.src = `${DATA_PATH}loader.js`
      script.async = true
      script.onload = () => {
        setStatus('ready')
        trackGameEvent('game_runtime_loaded', eventParams)
      }
      script.onerror = () => {
        setStatus('error')
        trackGameEvent('game_start_error', { ...eventParams, error_reason: 'emulator_load_failed' })
      }
      document.body.appendChild(script)
    }

    void start()

    return () => {
      cancelled = true
      abort.abort()
      try {
        window.EJS_emulator?.destroy?.()
      } catch {
        // ignore cleanup errors
      }
      script?.remove()
      delete window.EJS_gameUrl
      delete window.EJS_core
      delete window.EJS_ready
      delete window.EJS_onGameStart
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [romUrl, core, gameName, attempt])

  useEffect(() => {
    function handleFullscreenChange() {
      setIsFullscreen(document.fullscreenElement === shellRef.current)
    }
    document.addEventListener('fullscreenchange', handleFullscreenChange)
    return () => document.removeEventListener('fullscreenchange', handleFullscreenChange)
  }, [])

  async function toggleFullscreen() {
    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen()
        trackGameEvent('game_fullscreen_toggle', { ...eventParams, fullscreen: false })
      } else if (shellRef.current?.requestFullscreen) {
        await shellRef.current.requestFullscreen()
        trackGameEvent('game_fullscreen_toggle', { ...eventParams, fullscreen: true })
      }
    } catch {
      // EmulatorJS has its own fullscreen button as a fallback.
    }
  }

  function retry() {
    trackGameEvent('game_play_retry', { ...eventParams, retry_count: attempt + 1 })
    setAttempt((current) => current + 1)
  }

  return (
    <div
      className={`relative isolate min-h-0 w-full overflow-hidden bg-black text-white ${className}`}
      onPointerDown={() => setShowTapHint(false)}
      ref={shellRef}
    >
      <div id="local-game" className="absolute inset-0 h-full w-full" />
      {showTapHint && status !== 'error' ? (
        <p className="pointer-events-none absolute bottom-16 left-1/2 z-30 -translate-x-1/2 whitespace-nowrap rounded bg-black/70 px-3 py-1.5 text-xs text-white/85">
          {t.tapHint}
        </p>
      ) : null}
      {status === 'loading' ? (
        <div
          aria-live="polite"
          className="pointer-events-none absolute inset-0 z-10 bg-black/90"
          role="status"
        >
          <div className="grid h-full place-items-center p-6 text-center">
            <div>
              <span className="loading loading-spinner loading-lg" aria-hidden="true" />
              <p className="mt-4 text-sm">{phase === 'downloading' ? t.downloading : t.starting}</p>
              <p className="mt-1 text-xs text-white/60">
                {progress.total
                  ? `${formatMB(progress.loaded)} / ${formatMB(progress.total)}`
                  : formatMB(progress.loaded)}
              </p>
            </div>
          </div>
          {/* GGEMU-style bottom progress bar: the ROM download is the long
              wait on a play page, so its real byte progress stays visible
              at the bottom edge until the emulator takes over. */}
          <div className="absolute inset-x-0 bottom-0">
            <div className="flex items-end justify-between px-4 pb-2 text-xs text-white/85">
              <span>{phase === 'downloading' ? t.downloading : t.starting}</span>
              <span className="font-mono">
                {progress.total ? formatPercent(progress.loaded, progress.total) : formatMB(progress.loaded)}
              </span>
            </div>
            <progress
              aria-label={phase === 'downloading' ? t.downloading : t.starting}
              className="progress progress-success block h-1.5 w-full rounded-none"
              max={progress.total ?? undefined}
              value={progress.total ? progress.loaded : undefined}
            />
          </div>
        </div>
      ) : null}
      {status === 'error' ? (
        <div
          aria-live="polite"
          className="absolute inset-0 z-10 grid place-items-center bg-black/90 p-6 text-center"
          role="alert"
        >
          <div className="max-w-sm">
            <p className="font-semibold text-red-400">{t.errorTitle}</p>
            <p className="mt-2 text-sm text-white/70">{t.errorBody}</p>
            <div className="mt-4 flex flex-wrap justify-center gap-2">
              <button className="btn btn-primary" onClick={retry} type="button">
                {t.retry}
              </button>
            </div>
          </div>
        </div>
      ) : null}
      <div className="absolute right-2 top-2 z-20 flex gap-2">
        <PhonePadHost locale={locale} />
        <button
          aria-label={isFullscreen ? t.exitFullscreen : t.fullscreen}
          className="btn btn-sm border border-white/30 bg-black/75 text-white hover:bg-black"
          onClick={toggleFullscreen}
          type="button"
        >
          <i className={isFullscreen ? 'ri-fullscreen-exit-line' : 'ri-fullscreen-line'} aria-hidden="true" />
          <span className="hidden sm:inline">{isFullscreen ? t.exitFullscreen : t.fullscreen}</span>
        </button>
      </div>
    </div>
  )
}
