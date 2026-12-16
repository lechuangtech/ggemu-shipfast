import { Link, createFileRoute } from '@tanstack/react-router'

import { SiteLayout } from '#/components/site-layout'
import { GENRE_COLLECTIONS } from '#/lib/collections'
import { getGenreIndexData, type Locale } from '#/lib/ggemu'
import { normalizeLocale } from '#/lib/i18n'
import { getLocalizedSeoLinks, getSeoOrigin } from '#/lib/seo'

const copy: Record<
  Locale,
  { title: string; description: string; intro: string; gamesCount: string }
> = {
  'zh-CN': {
    title: '游戏类型',
    description:
      '按类型逛游戏：平台跳跃、格斗、清版过关、RPG、益智、竞速……每个类型的经典作品，一页集齐。',
    intro:
      '今天想玩什么味儿的？挑一个类型，从最热门的那款开始。',
    gamesCount: '款游戏',
  },
  en: {
    title: 'Game Genres',
    description:
      'Browse by genre: platformers, fighting, beat \u2019em ups, RPGs, puzzle, racing — the classics of every genre on one page.',
    intro:
      'What flavor are you in the mood for? Pick a genre and start with its most-played game.',
    gamesCount: 'games',
  },
  ja: {
    title: 'ゲームジャンル',
    description:
      'ジャンルで探す：プラットフォーム、格闘、ベルトスクロール、RPG、パズル、レース——各ジャンルの名作を一ページに。',
    intro:
      '今日はどんな味がいい？ジャンルを選んで、一番人気の作品からどうぞ。',
    gamesCount: '本',
  },
}

export const Route = createFileRoute('/$locale/genres')({
  loader: async ({ params }) => {
    const [seoOrigin, data] = await Promise.all([
      getSeoOrigin(),
      getGenreIndexData(),
    ])

    return { ...data, locale: normalizeLocale(params.locale), seoOrigin }
  },
  head: ({ loaderData, params }) => {
    const locale = normalizeLocale(params.locale)
    const t = copy[locale]

    return {
      links: loaderData?.seoOrigin
        ? getLocalizedSeoLinks({
            locale,
            origin: loaderData.seoOrigin,
            path: '/genres',
          })
        : undefined,
      meta: [
        { title: `${t.title} | RetroPlay SEA` },
        { name: 'description', content: t.description },
      ],
    }
  },
  component: GenreIndexPage,
})

function GenreIndexPage() {
  const data = Route.useLoaderData()
  const lang = data.locale
  const t = copy[lang]
  const defById = new Map(GENRE_COLLECTIONS.map((def) => [def.id, def]))

  return (
    <SiteLayout locale={lang}>
      <section className="mx-auto w-full max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
        <h1 className="text-3xl font-semibold text-base-content">{t.title}</h1>
        <p className="mt-2 max-w-2xl text-sm leading-6 text-base-content/70">
          {t.intro}
        </p>

        <div className="mt-6 grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
          {data.entries.map((entry) => {
            const def = defById.get(entry.id)
            if (!def) return null
            const cover =
              entry.topGame?.game_cover_thumb ?? entry.topGame?.game_cover

            return (
              <Link
                className="group relative overflow-hidden rounded-xl border border-base-300 bg-base-200 shadow-sm transition duration-200 hover:-translate-y-0.5 hover:shadow-lg"
                key={entry.id}
                params={{ collectionId: entry.id, locale: lang }}
                to="/$locale/platform/$collectionId"
              >
                <figure className="relative aspect-[16/9] bg-base-300">
                  {cover ? (
                    <img
                      alt={def.title[lang]}
                      className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
                      loading="lazy"
                      src={cover}
                    />
                  ) : null}
                  <span className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/20 to-transparent" />
                  <span className="absolute inset-x-0 bottom-0 p-3">
                    <span className="block text-base font-semibold leading-snug text-white">
                      {def.title[lang]}
                    </span>
                    <span className="mt-0.5 block text-xs text-white/80">
                      {entry.total} {t.gamesCount}
                    </span>
                  </span>
                </figure>
              </Link>
            )
          })}
        </div>
      </section>
    </SiteLayout>
  )
}
