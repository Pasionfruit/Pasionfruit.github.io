import type { AdminDashboardId, AdminDashboardMeta } from './shared'

/**
 * The admin nav. Order here drives the icon bar in the top bar — there is no
 * hamburger menu and no section list once you are signed in as admin.
 *
 * Tasks sits in the middle and is where an admin lands. Health keeps the verse,
 * daily wellness, the next-event countdown and the training data and log; Finance is
 * a high-level money glance; Overview is a very high-level recap of the day and week.
 */
export const adminDashboards: AdminDashboardMeta[] = [
  {
    id: 'calendar',
    title: 'Calendar',
    path: '/admin/calendar',
    icon: 'calendar',
    summary: 'The month and week ahead, with the weather',
    accent: 'var(--accent-mocha)',
    eyebrow: 'Schedule',
  },
  {
    id: 'health',
    title: 'Health',
    path: '/admin/health',
    icon: 'health',
    summary: 'Verse of the day, daily wellness, the next event, and training',
    accent: '#87d1ff',
    eyebrow: 'Wellness',
  },
  {
    id: 'tasks',
    title: 'Tasks',
    path: '/admin/tasks',
    icon: 'tasks',
    summary: 'Food, training, chores, work and more for the day, and an hourly plan',
    accent: '#00cccc',
    eyebrow: 'Today',
  },
  {
    id: 'finance',
    title: 'Finance',
    path: '/admin/finance',
    icon: 'finance',
    summary: 'Net worth, spending this month, and what is due soon',
    accent: '#7dff95',
    eyebrow: 'Money',
  },
  {
    id: 'overview',
    title: 'Overview',
    path: '/admin/overview',
    icon: 'overview',
    summary: 'Sleep, fitness and the week at a glance, with the headlines folded below',
    accent: 'var(--accent-mocha)',
    eyebrow: 'Recap',
  },
]

export const adminDashboardsById: Record<AdminDashboardId, AdminDashboardMeta> =
  Object.fromEntries(adminDashboards.map((dashboard) => [dashboard.id, dashboard])) as Record<
    AdminDashboardId,
    AdminDashboardMeta
  >
