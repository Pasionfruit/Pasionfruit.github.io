export type TodoistDue = {
  date?: string
  datetime?: string
  string?: string
  timezone?: string
  is_recurring?: boolean
}

export type TodoistTask = {
  id: string
  parent_id?: string | null
  project_id?: string | null
  section_id?: string | null
  content: string
  description?: string
  labels?: string[]
  priority: number
  is_completed: boolean
  child_order?: number
  due?: TodoistDue | null
}
