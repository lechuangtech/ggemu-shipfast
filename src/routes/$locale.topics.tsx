import { Link, createFileRoute } from '@tanstack/react-router'

import { SiteLayout } from '#/components/site-layout'
import { TOPIC_COLLECTIONS } from '#/lib/collections'
import { getTopicIndexData, type Locale } from '#/lib/ggemu'
import { normalizeLocale } from '#/lib/i18n'
import { getLocalizedSeoLinks, getSeoOrigin } from '#/lib/seo'

const copy: Record<
  Locale,
  { title: string; description: string; intro: string; gamesCount: string }
> = {
  'zh-CN': {
    title: '游戏专题',
    description:
      '按主题逛游戏：超级英雄、忍者、篮球、足球、机甲高达、麻将——想玩的题材，一页集齐。',
    intro: '按题材找游戏：英雄、忍者、球场、机甲、麻将桌，挑一个专题开玩。',
    gamesCount: '款游戏',
  },
  en: {
    title: 'Game Topics',
    description:
      'Browse by topic: superheroes, ninja, basketball, soccer, mecha and mahjong — every theme on one page.',
    intro: 'Browse by theme: heroes, ninja, courts, mecha and the mahjong table.',
    gamesCount: 'games',
  },
  ja: {
    title: 'ゲーム特集',
    description:
      'テーマで探す：スーパーヒーロー、忍者、バスケ、サッカー、ロボット、麻雀。',
    intro: 'テーマで探す：ヒーロー、忍者、コート、ロボット、麻雀卓。',
    gamesCount: '本',
  },
}

export const Route = createFileRoute('/$locale/topics')({
  loader: async ({ params }) => {
    const [seoOrigin, data] = await Promise.all([
      getSeoOrigin(),
      getTopicIndexData(),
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
            path: '/topics',
          })
        : undefined,
      meta: [
        { title: `${t.title} | RetroPlay SEA` },
        { name: 'description', content: t.description },
      ],
    }
  },
  component: TopicIndexPage,
})

function TopicIndexPage() {
  const data = Route.useLoaderData()
  const lang = data.locale
  const t = copy[lang]
  const defById = new Map(TOPIC_COLLECTIONS.map((def) => [def.id, def]))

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
