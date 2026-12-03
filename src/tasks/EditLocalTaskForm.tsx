import { useState } from 'react'
import { Trash2 } from 'lucide-react'
import type { LocalTask, TaskSection } from '../data/localTasks/client'
import { SECTION_ICONS, SECTION_LABELS, SECTION_ORDER } from './sectionMeta'
import type { LocalTasksStore } from './useLocalTasks'

/**
 * The form a task opens into when its name is clicked: the same fields as a new task
 * (title, type, date) with Save, Delete and Cancel.
 */
export function EditLocalTaskForm({
  task,
  store,
  onClose,
}: {
  task: LocalTask
  store: LocalTasksStore
  onClose: () => void
}) {
  const [title, setTitle] = useState(task.title)
  const [section, setSection] = useState<TaskSection>(task.section)
  const [due, setDue] = useState(task.due)
  const [isSaving, setIsSaving] = useState(false)

  async function save() {
    const trimmed = title.trim()
    if (!trimmed || isSaving) return
    setIsSaving(true)
    const saved = await store.update(task.id, { title: trimmed, section, due })
    setIsSaving(false)
    if (saved) onClose()
  }

  return (
    <form
      className="tasks-add-form is-editing-task"
      aria-label={`Edit ${task.title}`}
      onSubmit={(event) => {
        event.preventDefault()
        void save()
      }}
    >
      <input
        className="task-input"
        value={title}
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
        onChange={(event) => setDue(event.target.value)}
      />
      <button type="submit" className="task-btn is-primary" disabled={isSaving || !title.trim()}>
        Save
      </button>
      <button type="button" className="task-btn" onClick={onClose}>
        Cancel
      </button>
      <button
        type="button"
        className="task-btn is-danger"
        aria-label={`Delete ${task.title}`}
        onClick={() => void store.remove(task.id)}
      >
        <Trash2 size={14} aria-hidden="true" /> Delete
      </button>
    </form>
  )
}
