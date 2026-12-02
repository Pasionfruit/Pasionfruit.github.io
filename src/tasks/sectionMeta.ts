import { Briefcase, Dumbbell, LayoutGrid, Shapes, SprayCan, Utensils, type LucideIcon } from 'lucide-react'
import type { TaskSection } from '../data/localTasks/client'
import type { TypeFilter } from './taskDay'

export const SECTION_LABELS: Record<TaskSection, string> = {
  food: 'Food',
  training: 'Training',
  chores: 'Chores',
  work: 'Work',
  etc: 'ETC',
}

export const SECTION_ICONS: Record<TaskSection, LucideIcon> = {
  food: Utensils,
  training: Dumbbell,
  chores: SprayCan,
  work: Briefcase,
  etc: Shapes,
}

/** The types in the order they are shown and offered. */
export const SECTION_ORDER: TaskSection[] = ['food', 'training', 'chores', 'work', 'etc']

/** The filter pills, in the order they are offered. */
export const FILTERS: { id: TypeFilter; label: string; icon: LucideIcon }[] = [
  { id: 'all', label: 'All', icon: LayoutGrid },
  { id: 'training', label: SECTION_LABELS.training, icon: SECTION_ICONS.training },
  { id: 'chores', label: SECTION_LABELS.chores, icon: SECTION_ICONS.chores },
  { id: 'work', label: SECTION_LABELS.work, icon: SECTION_ICONS.work },
  { id: 'food', label: SECTION_LABELS.food, icon: SECTION_ICONS.food },
  { id: 'etc', label: SECTION_LABELS.etc, icon: SECTION_ICONS.etc },
]
