import { useState } from 'react'
import { Plus, X } from 'lucide-react'
import type { TaskSection } from '../data/localTasks/client'
import { todayKey } from '../data/todoist/dates'
import { parseTask } from './parseTask'
import { SECTION_ICONS, SECTION_LABELS, SECTION_ORDER } from './sectionMeta'
import type { LocalTasksStore } from './useLocalTasks'

/**
 * The one way to add a task: a button that opens a small form with a title, a
 * due date and the type. The type starts as the filter on screen (work under
 * All); a task added while viewing tomorrow starts due tomorrow. The title is read
 * for a date ("dec 5", "tomorrow") and a repeat ("every other tuesday", "every 3
 * days"): the date sets the due day, the repeat becomes a rule, and neither stays in
 * the title. A date picked in the form wins over one typed.
 */
export function AddLocalTaskForm({
  store,
  defaultSection,
  defaultDue,
}: {
  store: LocalTasksStore
  defaultSection: TaskSection
  defaultDue: string
}) {
  const [isOpen, setIsOpen] = useState(false)
  const [title, setTitle] = useState('')
  const [section, setSection] = useState<TaskSection>(defaultSection)
  const [due, setDue] = useState(defaultDue)
  const [dueChosen, setDueChosen] = useState(false)
  const [isAdding, setIsAdding] = useState(false)

  function open() {
    setSection(defaultSection)
    setDue(defaultDue)
    setDueChosen(false)
    setTitle('')
    setIsOpen(true)
  }

  async function submit() {
    const trimmed = title.trim()
    if (!trimmed || isAdding) return
    const today = todayKey()
    const parsed = parseTask(trimmed, today)
    setIsAdding(true)
    const added = await store.add({
      title: parsed.title,
      section,
      due: dueChosen || !parsed.due ? due : parsed.due,
      ...(parsed.repeat ? { repeat: parsed.repeat, today } : {}),
    })
    setIsAdding(false)
    if (added) setIsOpen(false)
  }

  if (!isOpen) {
    return (
      <button type="button" className="tasks-add-open" disabled={store.offline} onClick={open}>
        <Plus size={18} aria-hidden="true" />
        <span>Add task</span>
      </button>
    )
  }

  return (
    <form
      className="tasks-add-form"
      aria-label="Add task"
      onSubmit={(event) => {
        event.preventDefault()
        void submit()
      }}
    >
      <input
        className="task-input"
        value={title}
        placeholder="What needs doing? Try “water plants every other tuesday”"
        aria-label="Task title"
        autoFocus
        onChange={(event) => setTitle(event.target.value)}
      />
      <div className="tasks-filters" role="group" aria-label="Task type">
        {SECTION_ORDER.map((id) => {
          const Icon = SECTION_ICONS[id]
          return (
            <button
              key={id}
              type="button"
              className={`tasks-filter${section === id ? ' is-active' : ''}`}
              aria-pressed={section === id}
              aria-label={SECTION_LABELS[id]}
              title={SECTION_LABELS[id]}
              onClick={() => setSection(id)}
            >
              <Icon size={16} aria-hidden="true" />
            </button>
          )
        })}
      </div>
      <input
        className="task-input"
        type="date"
        value={due}
        aria-label="Due date"
        onChange={(event) => {
          setDue(event.target.value)
          setDueChosen(Boolean(event.target.value))
        }}
      />
      <button type="submit" className="task-btn is-primary" disabled={isAdding || !title.trim()}>
        Add
      </button>
      <button type="button" className="task-btn" aria-label="Cancel" onClick={() => setIsOpen(false)}>
        <X size={14} aria-hidden="true" />
      </button>
    </form>
  )
}
