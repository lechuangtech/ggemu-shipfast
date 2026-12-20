import { Link, createFileRoute } from '@tanstack/react-router'

import { SiteLayout } from '#/components/site-layout'
import { FavoriteHeart, useFavorites } from '#/components/favorites'
import { useRecentPlayedGames } from '#/components/home/recent-played-games'
import type { Locale } from '#/lib/ggemu'
import { normalizeLocale } from '#/lib/i18n'
import { getLocalizedSeoLinks, getSeoOrigin } from '#/lib/seo'

// "My games": favorites + recently played, both stored only in this
// browser's localStorage (no account). Robots-disallowed, not in sitemap.
const copy: Record<
  Locale,
  {
    title: string
    intro: string
    favorites: string
    recent: string
    emptyFavorites: string
    emptyRecent: string
    browse: string
  }
> = {
  'zh-CN': {
    title: '我的游戏',
    intro: '收藏和最近玩过的游戏都在这里，只存在这台设备的浏览器里，不用注册账号。',
    favorites: '我的收藏',
    recent: '最近玩过',
    emptyFavorites: '还没有收藏。看到喜欢的游戏，点卡片右上角的爱心就能收进来。',
    emptyRecent: '还没有玩过游戏。挑一款开始吧。',
    browse: '去逛逛游戏',
  },
  en: {
    title: 'My Games',
    intro: 'Your favorites and recently played games, stored only in this browser — no account needed.',
    favorites: 'Favorites',
    recent: 'Recently Played',
    emptyFavorites: 'No favorites yet. Tap the heart on any game card to keep it here.',
    emptyRecent: 'Nothing played yet. Pick a game to start.',
    browse: 'Browse games',
  },
  ja: {
    title: 'マイゲーム',
    intro: 'お気に入りと最近遊んだゲームはここに。このブラウザ内だけに保存され、アカウント不要です。',
    favorites: 'お気に入り',
    recent: '最近遊んだ',
    emptyFavorites: 'まだお気に入りがありません。ゲームカードのハートをタップして追加しましょう。',
    emptyRecent: 'まだ遊んだゲームがありません。',
    browse: 'ゲームを探す',
  },
}

export const Route = createFileRoute('/$locale/my-games')({
  loader: () => getSeoOrigin(),
  head: ({ loaderData, params }) => {
    const locale = normalizeLocale(params.locale)
    return {
      links: loaderData
        ? getLocalizedSeoLinks({ locale, origin: loaderData, path: '/my-games' })
        : undefined,
      meta: [
        { title: `${copy[locale].title} | RetroPlay SEA` },
        { name: 'robots', content: 'noindex' },
      ],
    }
  },
  component: MyGamesPage,
})

function MyGamesPage() {
  const { locale } = Route.useParams()
  const lang = normalizeLocale(locale)
  const t = copy[lang]
  const favorites = useFavorites()
  const recent = useRecentPlayedGames()

  return (
    <SiteLayout locale={lang}>
      <section className="mx-auto w-full max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
        <h1 className="text-3xl font-semibold text-base-content">{t.title}</h1>
        <p className="mt-2 max-w-2xl text-sm leading-6 text-base-content/70">
          {t.intro}
        </p>

        <h2 className="mt-8 flex items-center gap-2 text-xl font-semibold">
          <i className="ri-heart-fill text-error" aria-hidden="true" />
          {t.favorites}
          <span className="text-sm font-normal text-base-content/50">
            {favorites.length}
          </span>
        </h2>
        {favorites.length > 0 ? (
          <div className="mt-3 rp-stagger grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
            {favorites.map((game) => (
              <GameTile game={game} key={game.id} lang={lang} showHeart />
            ))}
          </div>
        ) : (
          <EmptyState browse={t.browse} lang={lang} text={t.emptyFavorites} />
        )}

        <h2 className="mt-10 flex items-center gap-2 text-xl font-semibold">
          <i className="ri-history-line text-primary" aria-hidden="true" />
          {t.recent}
          <span className="text-sm font-normal text-base-content/50">
            {recent.length}
          </span>
        </h2>
        {recent.length > 0 ? (
          <div className="mt-3 rp-stagger grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
            {recent.map((game) => (
              <GameTile game={game} key={game.id} lang={lang} />
            ))}
          </div>
        ) : (
          <EmptyState browse={t.browse} lang={lang} text={t.emptyRecent} />
        )}
      </section>
    </SiteLayout>
  )
}

function GameTile({
  game,
  lang,
  showHeart = false,
}: {
  game: { cover?: string; id: string; name: string }
  lang: Locale
  showHeart?: boolean
}) {
  return (
    <Link
      className="group relative overflow-hidden rounded-xl border border-base-300 bg-base-200 shadow-sm transition duration-200 hover:-translate-y-0.5 hover:shadow-lg"
      params={{ gameId: game.id, locale: lang }}
      search={{}}
      to="/$locale/games/$gameId"
    >
      <figure className="relative aspect-[4/3] bg-base-300">
        {game.cover ? (
          <img
            alt={game.name}
            className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
            loading="lazy"
            src={game.cover}
          />
        ) : null}
        {showHeart ? <FavoriteHeart game={game} lang={lang} /> : null}
      </figure>
      <span className="block truncate p-2.5 text-sm font-medium">{game.name}</span>
    </Link>
  )
}

function EmptyState({
  browse,
  lang,
  text,
}: {
  browse: string
  lang: Locale
  text: string
}) {
  return (
    <div className="mt-3 rounded-xl border border-dashed border-base-300 p-6 text-center">
      <p className="text-sm text-base-content/60">{text}</p>
      <Link className="btn btn-primary btn-sm mt-3" params={{ locale: lang }} to="/$locale">
        {browse}
      </Link>
    </div>
  )
}
