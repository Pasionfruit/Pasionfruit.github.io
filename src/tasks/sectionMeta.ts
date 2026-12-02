import { Briefcase, Brush, Dumbbell, LayoutGrid, Utensils, type LucideIcon } from 'lucide-react'
import type { TaskSection } from '../data/localTasks/client'
import type { TypeFilter } from './taskDay'

export const SECTION_LABELS: Record<TaskSection, string> = {
  food: 'Food',
  training: 'Training',
  chores: 'Chores',
  work: 'Work',
}

export const SECTION_ICONS: Record<TaskSection, LucideIcon> = {
  food: Utensils,
  training: Dumbbell,
  chores: Brush,
  work: Briefcase,
}

/** The filter pills, in the order they are offered. */
export const FILTERS: { id: TypeFilter; label: string; icon: LucideIcon }[] = [
  { id: 'all', label: 'All', icon: LayoutGrid },
  { id: 'training', label: SECTION_LABELS.training, icon: SECTION_ICONS.training },
  { id: 'chores', label: SECTION_LABELS.chores, icon: SECTION_ICONS.chores },
  { id: 'work', label: SECTION_LABELS.work, icon: SECTION_ICONS.work },
  { id: 'food', label: SECTION_LABELS.food, icon: SECTION_ICONS.food },
]
