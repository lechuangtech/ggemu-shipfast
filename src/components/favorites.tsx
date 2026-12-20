import { useEffect, useState } from 'react'

import type { Locale, PublicGame } from '#/lib/ggemu'

// Favorites live in localStorage only (no account): a heart toggle on
// game cards and detail pages, listed on /$locale/my-games together
// with recently played games.
const FAVORITES_KEY = 'retroplay-favorite-games'
const FAVORITES_LIMIT = 200
const FAVORITES_EVENT = 'retroplay:favorites-changed'

export type FavoriteGame = {
  cover?: string
  id: string
  name: string
}

export function readFavorites(): Array<FavoriteGame> {
  try {
    const raw = window.localStorage.getItem(FAVORITES_KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw) as Array<FavoriteGame>
    return Array.isArray(parsed)
      ? parsed.filter((game) => game && typeof game.id === 'string')
      : []
  } catch {
    return []
  }
}

function writeFavorites(games: Array<FavoriteGame>) {
  try {
    window.localStorage.setItem(FAVORITES_KEY, JSON.stringify(games))
    window.dispatchEvent(new Event(FAVORITES_EVENT))
  } catch {
    // Storage full or blocked: favorites simply do not persist.
  }
}

export function toggleFavorite(game: FavoriteGame): boolean {
  const current = readFavorites()
  const exists = current.some((entry) => entry.id === game.id)
  writeFavorites(
    exists
      ? current.filter((entry) => entry.id !== game.id)
      : [game, ...current].slice(0, FAVORITES_LIMIT),
  )
  return !exists
}

export function useFavorites() {
  const [games, setGames] = useState<Array<FavoriteGame>>([])

  useEffect(() => {
    const sync = () => setGames(readFavorites())
    sync()
    window.addEventListener(FAVORITES_EVENT, sync)
    window.addEventListener('storage', sync)
    return () => {
      window.removeEventListener(FAVORITES_EVENT, sync)
      window.removeEventListener('storage', sync)
    }
  }, [])

  return games
}

const labels: Record<Locale, { add: string; remove: string }> = {
  'zh-CN': { add: '收藏', remove: '已收藏' },
  en: { add: 'Favorite', remove: 'Favorited' },
  ja: { add: 'お気に入り', remove: 'お気に入り済み' },
}

export function favoriteFromGame(
  game: PublicGame,
  fallbackId: string,
): FavoriteGame {
  return {
    cover: game.game_cover_thumb ?? game.game_cover,
    id: game.url_slug || game._id || fallbackId,
    name: game.name ?? fallbackId,
  }
}

// Heart toggle for the detail page action row.
export function FavoriteButton({
  game,
  lang,
}: {
  game: FavoriteGame
  lang: Locale
}) {
  const favorites = useFavorites()
  const active = favorites.some((entry) => entry.id === game.id)
  const t = labels[lang]

  return (
    <button
      aria-pressed={active}
      className={`btn btn-lg ${active ? 'btn-error' : 'btn-outline'}`}
      onClick={() => toggleFavorite(game)}
      type="button"
    >
      <i
        className={active ? 'ri-heart-fill rp-pop' : 'ri-heart-line'}
        aria-hidden="true"
        key={String(active)}
      />
      {active ? t.remove : t.add}
    </button>
  )
}

// Small heart overlay for game cards (inside a Link, so it stops the
// click from navigating).
export function FavoriteHeart({
  game,
  lang,
}: {
  game: FavoriteGame
  lang: Locale
}) {
  const favorites = useFavorites()
  const active = favorites.some((entry) => entry.id === game.id)
  const t = labels[lang]

  return (
    <button
      aria-label={active ? t.remove : t.add}
      aria-pressed={active}
      className={`absolute right-2 top-2 z-10 flex h-8 w-8 items-center justify-center rounded-full shadow transition ${
        active
          ? 'bg-error text-error-content'
          : 'bg-black/55 text-white hover:bg-black/75'
      }`}
      onClick={(event) => {
        event.preventDefault()
        event.stopPropagation()
        toggleFavorite(game)
      }}
      type="button"
    >
      <i
        className={active ? 'ri-heart-fill rp-pop' : 'ri-heart-line'}
        aria-hidden="true"
        key={String(active)}
      />
    </button>
  )
}
