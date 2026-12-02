import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react'
import { GripVertical } from 'lucide-react'
import { moveId } from './localOrder'

type Item = { id: string }

/**
 * A list the user can reorder by dragging a row's grip, or from the keyboard with the
 * grip focused and the arrow keys. It is built on pointer events so a finger works
 * the same as a mouse. While dragging, the rows move as you go; letting go saves the
 * order through `onReorder` (all the ids shown, in their new order).
 */
export function SortableList<T extends Item>({
  items,
  label,
  onReorder,
  children,
}: {
  items: T[]
  /** The name of an item, for the grip's accessible label. */
  label: (item: T) => string
  onReorder: (ids: string[]) => void
  /** Draws one row; put `grip` where the drag handle should sit. */
  children: (item: T, grip: ReactNode) => ReactNode
}) {
  const listRef = useRef<HTMLUListElement>(null)
  const [drag, setDrag] = useState<{ id: string; order: string[] } | null>(null)
  const [focusId, setFocusId] = useState<string | null>(null)

  const itemIds = items.map((item) => item.id)
  const order = drag ? drag.order : itemIds
  const byId = new Map(items.map((item) => [item.id, item]))
  const shown = order.map((id) => byId.get(id)).filter((item): item is T => Boolean(item))

  // A row moved with the keyboard is moved in the page, which can drop focus; give it back.
  useEffect(() => {
    if (!focusId) return
    const grips = Array.from(listRef.current?.querySelectorAll<HTMLElement>('[data-grip-for]') ?? [])
    grips.find((grip) => grip.dataset.gripFor === focusId)?.focus()
  }, [focusId, itemIds.join('|')])

  function targetIndex(id: string, pointerY: number) {
    const rows = Array.from(listRef.current?.children ?? []).filter(
      (row) => (row as HTMLElement).dataset.sortableId !== id,
    )
    return rows.filter((row) => {
      const box = row.getBoundingClientRect()
      return box.top + box.height / 2 < pointerY
    }).length
  }

  function start(event: PointerEvent<HTMLButtonElement>, id: string) {
    if (event.button !== 0 && event.pointerType === 'mouse') return
    event.preventDefault()
    event.currentTarget.setPointerCapture?.(event.pointerId)
    setDrag({ id, order: itemIds })
  }

  function move(event: PointerEvent<HTMLButtonElement>) {
    if (!drag) return
    const next = moveId(drag.order, drag.id, targetIndex(drag.id, event.clientY))
    if (next.join('|') !== drag.order.join('|')) setDrag({ id: drag.id, order: next })
  }

  function finish() {
    if (!drag) return
    const changed = drag.order.join('|') !== itemIds.join('|')
    const finalOrder = drag.order
    setDrag(null)
    if (changed) onReorder(finalOrder)
  }

  function keys(event: KeyboardEvent<HTMLButtonElement>, id: string) {
    const step = event.key === 'ArrowUp' ? -1 : event.key === 'ArrowDown' ? 1 : 0
    if (!step) return
    event.preventDefault()
    const at = itemIds.indexOf(id)
    const to = at + step
    if (at === -1 || to < 0 || to >= itemIds.length) return
    setFocusId(id)
    onReorder(moveId(itemIds, id, to))
  }

  return (
    <ul className="task-list" ref={listRef}>
      {shown.map((item) => {
        const grip = (
          <button
            type="button"
            className="task-grip"
            data-grip-for={item.id}
            aria-label={`Reorder ${label(item)}`}
            title="Drag to reorder, or use the arrow keys"
            onPointerDown={(event) => start(event, item.id)}
            onPointerMove={move}
            onPointerUp={finish}
            onPointerCancel={finish}
            onKeyDown={(event) => keys(event, item.id)}
          >
            <GripVertical size={15} aria-hidden="true" />
          </button>
        )
        return (
          <li
            key={item.id}
            className={`task-item${drag?.id === item.id ? ' is-dragging' : ''}`}
            data-depth="0"
            data-sortable-id={item.id}
          >
            {children(item, grip)}
          </li>
        )
      })}
    </ul>
  )
}
