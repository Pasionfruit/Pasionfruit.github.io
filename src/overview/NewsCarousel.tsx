import { useEffect, useState } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { getNews, type NewsItem, type NewsQuery } from '../data/news/client'
import { useNewsPlaces } from '../admin/news/useNewsPlaces'

const HEADLINES_PER_SLIDE = 3

function timeAgo(iso: string, now: number) {
  const time = new Date(iso).getTime()
  if (!iso || Number.isNaN(time)) return ''
  const minutes = Math.max(0, Math.round((now - time) / 60_000))
  if (minutes < 60) return `${minutes}m ago`
  const hours = Math.round(minutes / 60)
  return hours < 48 ? `${hours}h ago` : `${Math.round(hours / 24)}d ago`
}

type Loaded = { key: string; items: NewsItem[]; error: string; at: number }

/** One slide's top headlines. `query` is null until a place is known (then it says what it is waiting for). */
function Slide({
  title,
  subtitle,
  query,
  idToken,
  waiting,
  active,
}: {
  title: string
  subtitle: string
  query: NewsQuery | null
  idToken: string
  waiting: string
  active: boolean
}) {
  const key = query ? JSON.stringify(query) : ''
  const [loaded, setLoaded] = useState<Loaded | null>(null)

  useEffect(() => {
    if (!query) return
    let cancelled = false
    getNews(idToken, query)
      .then((items) => {
        if (!cancelled) setLoaded({ key, items, error: '', at: Date.now() })
      })
      .catch((caught: unknown) => {
        if (!cancelled) {
          setLoaded({ key, items: [], error: caught instanceof Error ? caught.message : 'Unable to load news', at: Date.now() })
        }
      })
    return () => {
      cancelled = true
    }
    // `key` stands for `query`, which is a new object on every render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, idToken])

  const current = loaded?.key === key ? loaded : null

  return (
    <section className="news-slide" aria-label={title} hidden={!active}>
      <h3 className="news-slide-title">
        {title}
        {subtitle ? <span className="news-slide-sub"> · {subtitle}</span> : null}
      </h3>
      {!query ? (
        <p className="sheets-meta">{waiting}</p>
      ) : !current ? (
        <p className="sheets-meta">Loading headlines…</p>
      ) : current.error ? (
        <p className="sheets-error">{current.error}</p>
      ) : current.items.length === 0 ? (
        <p className="tasks-empty">No headlines right now.</p>
      ) : (
        <ul className="news-slide-list">
          {current.items.slice(0, HEADLINES_PER_SLIDE).map((item) => (
            <li key={item.url}>
              <a href={item.url} target="_blank" rel="noreferrer">
                {item.title}
              </a>
              <span className="news-slide-meta">
                {[item.source, timeAgo(item.publishedAt, current.at)].filter(Boolean).join(' · ')}
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

/**
 * The news at a glance: one slide each for Local, State, National, International and Tech,
 * the top few headlines on each. Local and State follow the device location (State is the
 * state the location is in); the rest are fixed feeds.
 */
export function NewsCarousel({ idToken }: { idToken: string }) {
  const { status, places, error } = useNewsPlaces()
  const [index, setIndex] = useState(0)
  const waiting = status === 'error' ? error : 'Finding your location…'

  const slides = [
    {
      id: 'local',
      title: 'Local',
      subtitle: places?.local.label ?? '',
      query: places ? ({ place: places.local.place, region: places.local.region } satisfies NewsQuery) : null,
      waiting,
    },
    {
      id: 'state',
      title: 'State',
      subtitle: places?.local.region ?? '',
      query: places?.local.region ? ({ place: places.local.region } satisfies NewsQuery) : null,
      waiting,
    },
    { id: 'nation', title: 'National', subtitle: 'United States', query: { feed: 'nation' } satisfies NewsQuery, waiting: '' },
    { id: 'world', title: 'International', subtitle: 'World', query: { feed: 'world' } satisfies NewsQuery, waiting: '' },
    { id: 'tech', title: 'Tech', subtitle: '', query: { feed: 'tech' } satisfies NewsQuery, waiting: '' },
  ]
  const go = (next: number) => setIndex((next + slides.length) % slides.length)

  return (
    <section className="overview-card news-carousel" aria-label="News">
      <div className="news-carousel-head">
        <h2 className="overview-card-title">News</h2>
        <div className="news-carousel-controls">
          <button type="button" className="tasks-refresh" aria-label="Previous news" onClick={() => go(index - 1)}>
            <ChevronLeft size={16} aria-hidden="true" />
          </button>
          <div className="news-carousel-dots" role="tablist" aria-label="News categories">
            {slides.map((slide, position) => (
              <button
                key={slide.id}
                type="button"
                role="tab"
                aria-selected={position === index}
                aria-label={slide.title}
                title={slide.title}
                className={`news-carousel-dot${position === index ? ' is-active' : ''}`}
                onClick={() => go(position)}
              />
            ))}
          </div>
          <button type="button" className="tasks-refresh" aria-label="Next news" onClick={() => go(index + 1)}>
            <ChevronRight size={16} aria-hidden="true" />
          </button>
        </div>
      </div>
      {slides.map((slide, position) => (
        <Slide key={slide.id} {...slide} idToken={idToken} active={position === index} />
      ))}
    </section>
  )
}
