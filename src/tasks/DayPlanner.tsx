import { useEffect, useState, type CSSProperties } from 'react'
import { ChevronDown, ChevronRight, Plus, Trash2 } from 'lucide-react'
import type { DayBlock, TaskSection } from '../data/localTasks/client'
import { formatDayLabel } from '../data/todoist/dates'
import {
  blockPosition,
  DURATIONS,
  endAfter,
  formatTime,
  nextQuarter,
  nowPosition,
  plannerRange,
  STEP_MINUTES,
  toMinutes,
  toTime,
} from './planner'
import { SECTION_ICONS, SECTION_LABELS, SECTION_ORDER } from './sectionMeta'
import { matchesFilter, type TypeFilter } from './taskDay'
import type { DayBlocks } from './useDayBlocks'
import type { LocalTasksStore } from './useLocalTasks'

/** Something the day already holds that could be given a time. */
export type PlanSuggestion = { key: string; title: string; section: TaskSection; taskId?: string }

const CUSTOM = 'custom'
const FIRST_PICKABLE = 5 * 60
const LAST_PICKABLE = 24 * 60 - STEP_MINUTES

const START_OPTIONS: string[] = []
for (let minutes = FIRST_PICKABLE; minutes <= LAST_PICKABLE; minutes += STEP_MINUTES) START_OPTIONS.push(toTime(minutes))

function durationLabel(minutes: number) {
  if (minutes < 60) return `${minutes} min`
  const hours = minutes / 60
  return Number.isInteger(hours) ? `${hours} hr` : `${hours.toFixed(1)} hr`
}

/** The start the form offers: the next free quarter hour today, 9 AM on another day. */
function defaultStart(isToday: boolean) {
  if (!isToday) return '09:00'
  const next = toMinutes(nextQuarter(new Date()))
  return toTime(Math.min(LAST_PICKABLE, Math.max(FIRST_PICKABLE, next)))
}

/**
 * The hourly plan for the day on screen: a timeline you click into to set a
 * block. A block can schedule something the day already holds (a task, a meal,
 * a workout, a due chore) or be free text. Blocks that schedule a task share
 * its done state, so ticking either one ticks both. The server refuses
 * overlapping blocks and says which one is in the way.
 */
export function DayPlanner({
  date,
  today,
  filter,
  plan,
  tasks,
  suggestions,
  offline,
}: {
  date: string
  today: string
  filter: TypeFilter
  plan: DayBlocks
  tasks: LocalTasksStore
  suggestions: PlanSuggestion[]
  offline: boolean
}) {
  const isToday = date === today
  const [isFormOpen, setIsFormOpen] = useState(false)
  const [collapsed, setCollapsed] = useState(false)
  const [what, setWhat] = useState(CUSTOM)
  const [customTitle, setCustomTitle] = useState('')
  const [customSection, setCustomSection] = useState<TaskSection | ''>('')
  const [start, setStart] = useState(() => defaultStart(isToday))
  const [duration, setDuration] = useState(60)
  const [isSaving, setIsSaving] = useState(false)
  const [now, setNow] = useState(() => new Date())

  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 60_000)
    return () => window.clearInterval(timer)
  }, [])

  // What to be doing now, for when the plan is folded: today, the block covering this minute; another day, its first block.
  const nowMinutes = now.getHours() * 60 + now.getMinutes()
  const sorted = [...plan.blocks].sort((a, b) => toMinutes(a.start) - toMinutes(b.start))
  const current = isToday
    ? sorted.find((block) => toMinutes(block.start) <= nowMinutes && nowMinutes < toMinutes(block.end))
    : sorted[0]

  const visible = plan.blocks.filter((block) => matchesFilter(filter, block.section))
  const range = plannerRange(plan.blocks)
  const hours = Array.from({ length: range.endHour - range.startHour }, (_, index) => range.startHour + index)
  const nowTop = isToday ? nowPosition(now, range) : null

  // Offer what is not already on the plan, for the kinds the filter shows.
  const open = suggestions.filter(
    (suggestion) =>
      matchesFilter(filter, suggestion.section) &&
      !plan.blocks.some((block) =>
        suggestion.taskId ? block.taskId === suggestion.taskId : !block.taskId && block.title === suggestion.title,
      ),
  )
  const chosen = open.find((suggestion) => suggestion.key === what)
  const selectedValue = chosen ? what : CUSTOM

  function isBlockDone(block: DayBlock) {
    return block.taskId ? Boolean(tasks.tasks.find((task) => task.id === block.taskId)?.done) : block.done
  }

  function toggleBlock(block: DayBlock) {
    if (block.taskId) void tasks.setDone(block.taskId, !isBlockDone(block))
    else void plan.setDone(block.id, !block.done)
  }

  function openFormAt(hour: number) {
    setStart(toTime(Math.max(FIRST_PICKABLE, hour * 60)))
    setIsFormOpen(true)
  }

  async function handleAdd() {
    const title = chosen ? chosen.title : customTitle.trim()
    if (!title || isSaving) return
    setIsSaving(true)
    const added = await plan.add({
      date,
      start,
      end: endAfter(start, duration),
      title,
      section: chosen ? chosen.section : customSection,
      taskId: chosen?.taskId,
    })
    setIsSaving(false)
    if (added) {
      setWhat(CUSTOM)
      setCustomTitle('')
      setStart(endAfter(start, duration) === '24:00' ? start : endAfter(start, duration))
      setIsFormOpen(false)
    }
  }

  const gridStyle = { '--planner-hours': hours.length } as CSSProperties

  return (
    <section className="tasks-group planner" aria-label="Hourly plan">
      <header className="tasks-group-header">
        <h2>
          <button
            type="button"
            className="planner-toggle"
            aria-expanded={!collapsed}
            onClick={() => setCollapsed((value) => !value)}
          >
            {collapsed ? <ChevronRight size={15} aria-hidden="true" /> : <ChevronDown size={15} aria-hidden="true" />}
            Hourly plan <span className="tasks-subtle">{formatDayLabel(date)}</span>
          </button>
        </h2>
        <button
          type="button"
          className="task-btn"
          hidden={collapsed}
          disabled={offline}
          aria-expanded={isFormOpen}
          onClick={() => {
            if (!isFormOpen) setStart(defaultStart(isToday))
            setIsFormOpen((openNow) => !openNow)
          }}
        >
          <Plus size={13} aria-hidden="true" /> Add block
        </button>
      </header>

      {offline ? <p className="tasks-empty">The tasks server is off, so there is no plan to show.</p> : null}
      {plan.error && !offline ? (
        <p className="sheets-error" role="alert">
          {plan.error}
        </p>
      ) : null}

      {collapsed && !offline ? (
        <p className="planner-summary" role="status">
          {current ? (
            <>
              <strong>{isToday ? 'Now' : 'First up'}:</strong> {current.title}{' '}
              <span className="tasks-subtle">
                {formatTime(current.start)} – {formatTime(current.end)}
              </span>
            </>
          ) : (
            <span className="tasks-subtle">{isToday ? 'Nothing scheduled this hour.' : 'Nothing scheduled.'}</span>
          )}
        </p>
      ) : null}

      {!collapsed && isFormOpen ? (
        <form
          className="task-add-form planner-form"
          onSubmit={(event) => {
            event.preventDefault()
            void handleAdd()
          }}
        >
          <label className="planner-field planner-field-wide">
            <span>What</span>
            <select
              className="task-input"
              value={selectedValue}
              onChange={(event) => setWhat(event.target.value)}
              aria-label="What to schedule"
            >
              <option value={CUSTOM}>Something else…</option>
              {SECTION_ORDER.map((section) => {
                const group = open.filter((suggestion) => suggestion.section === section)
                return group.length ? (
                  <optgroup key={section} label={SECTION_LABELS[section]}>
                    {group.map((suggestion) => (
                      <option key={suggestion.key} value={suggestion.key}>
                        {suggestion.title}
                      </option>
                    ))}
                  </optgroup>
                ) : null
              })}
            </select>
          </label>

          {chosen ? null : (
            <>
              <label className="planner-field planner-field-wide">
                <span>Title</span>
                <input
                  className="task-input"
                  value={customTitle}
                  placeholder="Name the block"
                  aria-label="Block title"
                  autoFocus
                  onChange={(event) => setCustomTitle(event.target.value)}
                />
              </label>
              <label className="planner-field">
                <span>Type</span>
                <select
                  className="task-input"
                  value={customSection}
                  aria-label="Block type"
                  onChange={(event) => setCustomSection(event.target.value as TaskSection | '')}
                >
                  <option value="">None</option>
                  {SECTION_ORDER.map((section) => (
                    <option key={section} value={section}>
                      {SECTION_LABELS[section]}
                    </option>
                  ))}
                </select>
              </label>
            </>
          )}

          <label className="planner-field">
            <span>Start</span>
            <select
              className="task-input"
              value={start}
              aria-label="Block start"
              onChange={(event) => setStart(event.target.value)}
            >
              {START_OPTIONS.map((time) => (
                <option key={time} value={time}>
                  {formatTime(time)}
                </option>
              ))}
            </select>
          </label>
          <label className="planner-field">
            <span>Length</span>
            <select
              className="task-input"
              value={duration}
              aria-label="Block length"
              onChange={(event) => setDuration(Number(event.target.value))}
            >
              {DURATIONS.map((minutes) => (
                <option key={minutes} value={minutes}>
                  {durationLabel(minutes)}
                </option>
              ))}
            </select>
          </label>

          <div className="task-edit-actions">
            <button
              type="submit"
              className="task-btn is-primary"
              disabled={isSaving || (!chosen && !customTitle.trim())}
            >
              Add to plan
            </button>
            <button type="button" className="task-btn" onClick={() => setIsFormOpen(false)}>
              Cancel
            </button>
          </div>
        </form>
      ) : null}

      {collapsed ? null : (
      <div className="planner-grid" style={gridStyle}>
        <div className="planner-rows">
          {hours.map((hour) => (
            <button
              key={hour}
              type="button"
              className="planner-hour"
              disabled={offline}
              aria-label={`Plan something at ${formatTime(toTime(hour * 60))}`}
              onClick={() => openFormAt(hour)}
            >
              <span className="planner-hour-label">{formatTime(toTime(hour * 60))}</span>
            </button>
          ))}
        </div>

        <div className="planner-lane">
          {visible.map((block) => {
            const { top, height } = blockPosition(block, range)
            const done = isBlockDone(block)
            const Icon = block.section ? SECTION_ICONS[block.section] : null
            const isShort = toMinutes(block.end) - toMinutes(block.start) <= 30
            return (
              <div
                key={block.id}
                className={`planner-block${done ? ' is-done' : ''}${isShort ? ' is-short' : ''}`}
                data-section={block.section || 'none'}
                style={{ top: `${top}%`, height: `${height}%` }}
              >
                <button
                  type="button"
                  className={`task-check${done ? ' is-done' : ''}`}
                  data-priority="4"
                  aria-label={`${done ? 'Reopen' : 'Complete'} ${block.title}`}
                  onClick={() => toggleBlock(block)}
                />
                <div className="planner-block-body">
                  <p className="planner-block-title">
                    {Icon ? <Icon size={12} aria-hidden="true" /> : null}
                    <span>{block.title}</span>
                  </p>
                  <p className="planner-block-time">
                    {formatTime(block.start)} – {formatTime(block.end)}
                  </p>
                </div>
                <button
                  type="button"
                  className="planner-block-remove"
                  aria-label={`Remove ${block.title} from the plan`}
                  onClick={() => void plan.remove(block.id)}
                >
                  <Trash2 size={13} aria-hidden="true" />
                </button>
              </div>
            )
          })}
          {nowTop !== null ? <div className="planner-now" style={{ top: `${nowTop}%` }} aria-hidden="true" /> : null}
        </div>
      </div>
      )}
    </section>
  )
}
