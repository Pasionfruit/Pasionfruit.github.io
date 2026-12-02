import { useState, type CSSProperties, type ReactNode } from 'react'
import { Check, Moon, RotateCcw } from 'lucide-react'
import { useOutletContext } from 'react-router-dom'
import { CiaraDashboard } from '../admin/ciara/CiaraDashboard'
import { needsAttention } from '../admin/chores/choreStatus'
import { formatDayLabel, todayKey } from '../data/todoist/dates'
import { adminDashboardsById } from '../siteContent'
import { workoutTitle } from '../tasks/useDayData'
import { TenDayForecast } from '../weather/TenDayForecast'
import type { WeatherHook } from '../weather/useWeather'
import '../weather/weather.css'
import { NewsCarousel } from './NewsCarousel'
import { addDays, latestSleep, mondayOf, sessionsOf, taskCounts, weekTraining } from './recap'
import { useOverview } from './useOverview'
import './overview.css'

const plural = (count: number, word: string) => `${count} ${word}${count === 1 ? '' : 's'}`
const show = (value: number | null, unit = '') => (value === null ? '—' : `${value}${unit}`)

function Card({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="overview-card" aria-label={title}>
      <h2 className="overview-card-title">{title}</h2>
      {children}
    </section>
  )
}

/**
 * A very high-level recap of the day and the week: last night's sleep, today's
 * workouts, what the week holds (training sessions, tasks, chores) and what is
 * on today, then the ten-day forecast and a carousel of the news (local, state,
 * national, international, tech). Each card says plainly when its source could
 * not be read. WW + TG sits folded at the bottom under Ciara.
 */
export function OverviewPage({ idToken = '' }: { idToken?: string }) {
  const today = todayKey()
  const { data, refresh } = useOverview(today)
  const [showCiara, setShowCiara] = useState(false)
  // The weather the admin layout already holds; absent where there is no layout (tests).
  const weather = useOutletContext<WeatherHook | undefined>()

  const sleep = data ? latestSleep(data.wellness) : null
  const sessions = data ? sessionsOf(today, data.training, data.garmin) : []
  const week = data ? weekTraining(today, data.training, data.garmin) : null
  const tasks = data?.tasks ? taskCounts(data.tasks, today) : null
  const weekEnd = addDays(mondayOf(today), 6)
  const choresToday = data?.chores?.filter((chore) => needsAttention(chore, today)).length ?? null
  const choresWeek = data?.chores?.filter((chore) => needsAttention(chore, weekEnd)).length ?? null
  const percent = week && week.planned > 0 ? Math.round((week.done / week.planned) * 100) : 0

  return (
    <div
      className="admin-page admin-bare overview-page"
      style={{ '--page-accent': adminDashboardsById.overview.accent } as CSSProperties}
    >
      <div className="overview-toolbar">
        <h1 className="overview-title">Overview</h1>
        <span className="overview-date">{formatDayLabel(today)}</span>
        <button type="button" className="tasks-refresh" onClick={refresh} aria-label="Refresh overview" title="Refresh overview">
          <RotateCcw size={14} aria-hidden="true" />
        </button>
      </div>

      {!data ? <p className="sheets-meta">Loading overview…</p> : null}

      {data ? (
        <div className="overview-grid">
          <Card title="Sleep">
            {sleep ? (
              <>
                <p className="overview-big">
                  <Moon size={18} aria-hidden="true" /> {show(sleep.score)}
                  <span className="overview-unit"> score</span>
                </p>
                <p className="overview-sub">
                  {show(sleep.hours, ' h')} asleep · resting HR {show(sleep.restingHr)} · HRV {show(sleep.hrv)}
                </p>
                <p className="overview-sub">
                  Body battery {show(sleep.bodyBattery)} · {formatDayLabel(sleep.date)}
                </p>
              </>
            ) : (
              <p className="tasks-empty">No sleep data from the watch yet.</p>
            )}
          </Card>

          <Card title="Fitness today">
            {sessions.length === 0 ? (
              <p className="tasks-empty">No workout planned today.</p>
            ) : (
              <ul className="overview-list">
                {sessions.map((session) => (
                  <li key={session.label} className={session.done ? 'is-done' : ''}>
                    <span className={`overview-tick${session.done ? ' is-done' : ''}`} aria-hidden="true">
                      {session.done ? <Check size={11} /> : null}
                    </span>
                    <span>
                      {session.label} · {workoutTitle(session.workout) || 'Workout'}
                      {session.done ? ' · done' : ''}
                    </span>
                  </li>
                ))}
              </ul>
            )}
            {sleep?.date === today && (sleep.steps !== null || sleep.intensityMinutes !== null) ? (
              <p className="overview-sub">
                {show(sleep.steps)} steps · {show(sleep.intensityMinutes)} intensity min
              </p>
            ) : null}
          </Card>

          <Card title="This week">
            <p className="overview-big">
              {week?.done ?? 0}
              <span className="overview-unit"> of {plural(week?.planned ?? 0, 'session')} done</span>
            </p>
            <div
              className="overview-bar"
              role="progressbar"
              aria-label="Training sessions done this week"
              aria-valuemin={0}
              aria-valuemax={week?.planned ?? 0}
              aria-valuenow={week?.done ?? 0}
            >
              <span style={{ width: `${percent}%` }} />
            </div>
            <ul className="overview-list">
              <li>
                <span>
                  {tasks ? `${plural(tasks.thisWeek, 'task')} due by Sunday` : 'Tasks: the tasks server is off'}
                  {tasks && tasks.overdue > 0 ? ` · ${tasks.overdue} overdue` : ''}
                </span>
              </li>
              <li>
                <span>{choresWeek === null ? 'Chores unavailable' : `${plural(choresWeek, 'chore')} due`}</span>
              </li>
            </ul>
          </Card>

          <Card title="Today">
            <ul className="overview-list">
              <li>
                <span>
                  {data.meals === null
                    ? 'Meals: the tasks server is off'
                    : data.meals.length === 0
                      ? 'Nothing planned to cook'
                      : `Cook ${data.meals.map((meal) => meal.title).join(', ')}`}
                </span>
              </li>
              <li>
                <span>{tasks ? `${plural(tasks.today, 'open task')}` : 'Tasks: the tasks server is off'}</span>
              </li>
              <li>
                <span>{choresToday === null ? 'Chores unavailable' : `${plural(choresToday, 'chore')} due`}</span>
              </li>
            </ul>
          </Card>
        </div>
      ) : null}

      {weather ? (
        <section className="overview-card" aria-label="Ten day forecast">
          <TenDayForecast coords={weather.coords} place={weather.place} onLocate={weather.retry} />
        </section>
      ) : null}

      <NewsCarousel idToken={idToken} />

      <details
        className="overview-headlines"
        onToggle={(event) => setShowCiara((event.currentTarget as HTMLDetailsElement).open)}
      >
        <summary>Ciara</summary>
        {showCiara ? (
          <div className="page-grid">
            <CiaraDashboard idToken={idToken} />
          </div>
        ) : null}
      </details>
    </div>
  )
}

export default OverviewPage
