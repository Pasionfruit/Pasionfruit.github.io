import { useMemo, useState, type ReactNode } from 'react'
import { RotateCcw } from 'lucide-react'
import { DayPlanner, type PlanSuggestion } from './DayPlanner'
import { FoodSection } from './sections/FoodSection'
import { TrainingSection } from './sections/TrainingSection'
import { ChoresSection } from './sections/ChoresSection'
import { WorkSection } from './sections/WorkSection'
import { EtcSection } from './sections/EtcSection'
import { AddLocalTaskForm } from './AddLocalTaskForm'
import { FILTERS, SECTION_ICONS, SECTION_LABELS, SECTION_ORDER } from './sectionMeta'
import { doneTasksFor, openTasksFor, type TypeFilter } from './taskDay'
import { useDayBlocks } from './useDayBlocks'
import { useChores, useMeals, useTraining, workoutTitle } from './useDayData'
import { useLocalTasks } from './useLocalTasks'
import { needsAttention } from '../admin/chores/choreStatus'
import { formatDayLabel, todayKey, tomorrowKey } from '../data/todoist/dates'
import type { TaskSection } from '../data/localTasks/client'
import './tasks.css'

type Day = 'today' | 'tomorrow'

function Section({ section, count, children }: { section: TaskSection; count: number; children: ReactNode }) {
  const Icon = SECTION_ICONS[section]
  return (
    <section className="tasks-group" aria-label={SECTION_LABELS[section]}>
      <header className="tasks-group-header">
        <h2>
          <Icon size={16} aria-hidden="true" />
          {SECTION_LABELS[section]}
          {count > 0 ? <span className="tasks-count">{count}</span> : null}
        </h2>
      </header>
      {children}
    </section>
  )
}

/**
 * The day in five sections (Food, Training, Chores, Work, ETC), filterable by type,
 * for today or tomorrow, with an hourly plan underneath. Food comes from the
 * POV Cooking meal plan, Training from the Training tab's plan plus what was
 * recorded (Garmin, Hevy), Chores from the recurring-chore list; each also
 * holds one-off tasks of its own, and Work is only those. Those tasks and the
 * hourly blocks live in files on the homelab, served by services/tasks.
 */
export function TasksPage({ idToken = '' }: { idToken?: string }) {
  // idToken is only for the chore manager's backlog, which is still in the db Worker; the tasks server needs no login.
  const store = useLocalTasks()
  const [filter, setFilter] = useState<TypeFilter>('all')
  const [day, setDay] = useState<Day>('today')
  const [refreshKey, setRefreshKey] = useState(0)

  const today = todayKey()
  const date = day === 'today' ? today : tomorrowKey()
  const online = !store.offline

  const food = useMeals(date, online, refreshKey)
  const training = useTraining(date, refreshKey)
  const chores = useChores(refreshKey)
  const plan = useDayBlocks(date, online, refreshKey)

  const dueChores = useMemo(
    () => chores.chores.filter((chore) => needsAttention(chore, date)),
    [chores.chores, date],
  )
  const openCount = (section: TaskSection) => openTasksFor(store.tasks, section, date, today).length
  const counts: Record<TaskSection, number> = {
    food: openCount('food') + food.meals.length,
    training: openCount('training') + training.slots.filter((slot) => !slot.activity).length,
    chores: openCount('chores') + dueChores.length,
    work: openCount('work'),
    etc: openCount('etc'),
  }

  // Everything the day holds that could be given a time, for the planner's picker.
  const suggestions: PlanSuggestion[] = useMemo(() => {
    const items: PlanSuggestion[] = []
    for (const section of SECTION_ORDER) {
      for (const task of openTasksFor(store.tasks, section, date, today)) {
        items.push({ key: `task:${task.id}`, title: task.title, section, taskId: task.id })
      }
    }
    for (const meal of food.meals) {
      items.push({ key: `meal:${meal.id ?? meal.title}`, title: `Cook ${meal.title}`, section: 'food' })
    }
    for (const slot of training.slots.filter((entry) => !entry.activity)) {
      items.push({
        key: `workout:${slot.label}`,
        title: `${slot.label} ${workoutTitle(slot.workout)}`.trim(),
        section: 'training',
      })
    }
    for (const chore of dueChores) {
      items.push({ key: `chore:${chore.id}`, title: chore.name, section: 'chores' })
    }
    return items
  }, [store.tasks, food.meals, training.slots, dueChores, date, today])

  function refresh() {
    setRefreshKey((key) => key + 1)
    void store.refresh()
  }

  // A chosen type always shows. Under All, a type with nothing in it stays out of the way.
  const busy: Record<TaskSection, boolean> = {
    food: food.isLoading || Boolean(online && food.error),
    training: training.isLoading || Boolean(training.error) || training.unplanned.length > 0,
    chores: chores.isLoading || Boolean(chores.error),
    work: false,
    etc: false,
  }
  const shown = (section: TaskSection) =>
    filter === section ||
    (filter === 'all' &&
      (counts[section] > 0 ||
        busy[section] ||
        doneTasksFor(store.tasks, section, date, today).length > 0))
  const nothingShown = filter === 'all' && !SECTION_ORDER.some(shown) && !store.isLoading

  return (
    <div className="tasks-page tasks-embedded">
      <div className="tasks-toolbar">
        <div className="tasks-filters" role="group" aria-label="Filter by type">
          {FILTERS.map((entry) => {
            const Icon = entry.icon
            return (
              <button
                key={entry.id}
                type="button"
                className={`tasks-filter${filter === entry.id ? ' is-active' : ''}`}
                aria-pressed={filter === entry.id}
                title={entry.label}
                onClick={() => setFilter(entry.id)}
              >
                <Icon size={15} aria-hidden="true" />
                <span>{entry.label}</span>
              </button>
            )
          })}
        </div>

        <div className="tasks-day-toggle" role="group" aria-label="Day">
          {(['today', 'tomorrow'] as const).map((id) => (
            <button
              key={id}
              type="button"
              className={`tasks-filter${day === id ? ' is-active' : ''}`}
              aria-pressed={day === id}
              onClick={() => setDay(id)}
            >
              {id === 'today' ? 'Today' : 'Tomorrow'}
            </button>
          ))}
          <button
            type="button"
            className="tasks-refresh"
            onClick={refresh}
            disabled={store.isLoading}
            aria-label="Refresh tasks"
            title="Refresh tasks"
          >
            <RotateCcw size={14} aria-hidden="true" />
          </button>
        </div>
      </div>

      <p className="tasks-dayline">{formatDayLabel(date)}</p>

      {store.offline ? (
        <p className="sheets-error" role="alert">
          {store.error} Tasks, meals and the hourly plan are kept on the homelab; training and chores still load
          without it.
        </p>
      ) : store.error ? (
        <p className="sheets-error" role="alert">
          {store.error}
        </p>
      ) : null}

      <div className={`tasks-view${filter === 'all' ? ' is-flat' : ''}`}>
        {nothingShown ? (
          <p className="tasks-empty">{day === 'today' ? 'Nothing planned for today.' : 'Nothing planned for tomorrow.'}</p>
        ) : null}
        {shown('food') ? (
          <Section section="food" count={counts.food}>
            <FoodSection
              store={store}
              date={date}
              today={today}
              meals={food.meals}
              error={online ? food.error : ''}
              isLoading={food.isLoading}
            />
          </Section>
        ) : null}
        {shown('training') ? (
          <Section section="training" count={counts.training}>
            <TrainingSection
              store={store}
              date={date}
              today={today}
              slots={training.slots}
              unplanned={training.unplanned}
              error={training.error}
              isLoading={training.isLoading}
            />
          </Section>
        ) : null}
        {shown('chores') ? (
          <Section section="chores" count={counts.chores}>
            <ChoresSection
              store={store}
              date={date}
              today={today}
              chores={chores.chores}
              error={chores.error}
              isLoading={chores.isLoading}
              onMarkDone={(chore) => void chores.markDone(chore)}
              idToken={idToken}
              onChoresChanged={() => setRefreshKey((key) => key + 1)}
            />
          </Section>
        ) : null}
        {shown('work') ? (
          <Section section="work" count={counts.work}>
            <WorkSection store={store} date={date} today={today} />
          </Section>
        ) : null}
        {shown('etc') ? (
          <Section section="etc" count={counts.etc}>
            <EtcSection store={store} date={date} today={today} />
          </Section>
        ) : null}

        <AddLocalTaskForm
          key={`${filter}:${date}`}
          store={store}
          defaultSection={filter === 'all' ? 'work' : filter}
          defaultDue={day === 'today' ? '' : date}
        />

        <DayPlanner
          key={date}
          date={date}
          today={today}
          filter={filter}
          plan={plan}
          tasks={store}
          suggestions={suggestions}
          offline={store.offline}
        />
      </div>
    </div>
  )
}

export default TasksPage
