import type { CSSProperties, ReactNode } from 'react'
import { RotateCcw } from 'lucide-react'
import { Link } from 'react-router-dom'
import { useLocalTasks } from './useLocalTasks'
import { FoodSection } from './sections/FoodSection'
import { TrainingSection } from './sections/TrainingSection'
import { ChoresSection } from './sections/ChoresSection'
import { WorkSection } from './sections/WorkSection'
import { formatDayLabel, todayKey } from '../data/todoist/dates'
import './tasks.css'

function Section({ title, count, children }: { title: string; count?: number; children: ReactNode }) {
  return (
    <section className="tasks-group" aria-label={title}>
      <header className="tasks-group-header">
        <h2>
          {title}
          {count ? <span className="tasks-count">{count}</span> : null}
        </h2>
      </header>
      {children}
    </section>
  )
}

/**
 * Today, in four sections. Food comes from the POV Cooking meal plan, Training
 * from the Training tab's plan and Garmin, Chores from the recurring-chore
 * list; each also holds one-off tasks of its own, and Work is only those.
 * The one-off tasks live in a file on the desktop, served by services/tasks.
 */
export function TasksPage({ idToken = '' }: { idToken?: string }) {
  // idToken is only for Chores, which still come from the db Worker; the tasks server needs no login.
  const store = useLocalTasks()
  const openIn = (section: string) => store.tasks.filter((task) => task.section === section && !task.done).length

  return (
    <div className="page-frame tasks-page" style={{ '--page-accent': '#d1453b' } as CSSProperties}>
      <section className="page-hero">
        <div className="page-hero-header">
          <Link to="/admin/tasks" className="back-link" aria-label="Back to tasks" title="Back to tasks">
            <span aria-hidden="true">&lt;</span>
          </Link>
          <div className="page-title-block">
            <p className="eyebrow">{formatDayLabel(todayKey())}</p>
            <h1>Tasks</h1>
          </div>
          <button
            type="button"
            className="tasks-refresh"
            onClick={() => void store.refresh()}
            disabled={store.isLoading}
            aria-label="Refresh tasks"
            title="Refresh tasks"
          >
            <RotateCcw size={14} aria-hidden="true" />
          </button>
        </div>
        <p className="page-summary">What to cook, how to train, which chores are due, and the work in front of you.</p>
      </section>

      {store.offline ? (
        <p className="sheets-error" role="alert">
          {store.error} Tasks and today’s meals are kept on the desktop; training and chores still load without it.
        </p>
      ) : store.error ? (
        <p className="sheets-error" role="alert">
          {store.error}
        </p>
      ) : null}

      <div className="tasks-view">
        <Section title="Food" count={openIn('food')}>
          <FoodSection store={store} />
        </Section>
        <Section title="Training" count={openIn('training')}>
          <TrainingSection store={store} />
        </Section>
        <Section title="Chores" count={openIn('chores')}>
          <ChoresSection idToken={idToken} store={store} />
        </Section>
        <Section title="Work" count={openIn('work')}>
          <WorkSection store={store} />
        </Section>
      </div>
    </div>
  )
}

export default TasksPage
