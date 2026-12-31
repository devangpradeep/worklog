import { invoke } from '@tauri-apps/api/core'

export type Theme = 'system' | 'light' | 'dark'
export type TimeFormat = '12h' | '24h'
export type CaptureMode = 'quick' | 'task' | 'switch'
export type CaptureContext = { mode: CaptureMode; generation: number; switchTaskId: number | null }
export type EntryKind = 'activity' | 'break'
export type TrackingAction = { kind: 'startDay' | 'startBreak' } | { kind: 'endDay' | 'endBreak' | 'stopTask'; id: number }
export type ReviewStatus = 'open' | 'reviewed' | 'needsReview'

export interface CategoryRule {
  categoryId: number
  pattern: string
  matchType: 'startsWith' | 'endsWith' | 'contains'
  enabled: boolean
}

export interface Settings {
  minimizeToTray: boolean
  theme: Theme
  timeFormat: TimeFormat
  hideAfterSave: boolean
  defaultCategory: number | null
  categoryRules: CategoryRule[]
  shortcut: string
  showConfirmation: boolean
  rememberCategory: boolean
  remindersEnabled: boolean
  taskRemindersEnabled: boolean
  taskReminderMinutes: number
  taskChecksEnabled: boolean
  taskCheckMinutes: number
  lunchReminderEnabled: boolean
  lunchReminderTime: string
  reminderTime: string
  workingDays: number[]
  snoozeMinutes: number
  notificationSound: boolean
  detectReferences: boolean
  referencePrefixes: string[]
}

export interface Category {
  id: number
  name: string
  color: string
  sortOrder: number
  isActive: boolean
}

export interface Snapshot {
  settings: Settings
  categories: Category[]
  captureCategory: number | null
  databasePath: string
  launchAtLogin: boolean | null
  globalShortcutAvailable: boolean
  platform: 'linux' | 'windows'
  shortcutError: string | null
  tracking: TrackingState
}

export interface Reference {
  prefix: string
  number: string
}

export interface Entry {
  id: number
  description: string
  reference: Reference | null
  categoryId: number | null
  activityAt: number
  endAt: number | null
  kind: EntryKind
  isRunning: boolean
  createdAt: number
  updatedAt: number
}

export type SwitchTaskSelection = Pick<Entry, 'id' | 'activityAt' | 'updatedAt'>

export interface EntryInput {
  description: string
  categoryId: number | null
  activityAt: number | null
  endAt: number | null
  updateEnd: boolean
  kind: EntryKind
  reference: Reference | null
  autoReference: boolean
}

export interface WorkSession {
  id: number
  startedAt: number
  endedAt: number | null
}

export interface WorkdaySummary {
  sessions: WorkSession[]
  totals: { workedMs: number; breakMs: number; completedBreaks: number } | null
}

export interface TrackingState {
  session: WorkSession | null
  tasks: Entry[]
  activeBreak: Entry | null
}

export interface EntryQuery {
  date: string | null
  search: string
  categoryId: number | null
  uncategorized: boolean
}

export interface Review {
  date: string
  notes: string
  status: ReviewStatus
  reviewedAt: number | null
}

export type ReviewAction = 'saveNotes' | 'markReviewed' | 'reopen'
export type DashboardRoute = { page: 'journal' | 'settings' } | { page: 'review'; date: string }
export type Transfer = 'backup' | 'restore' | 'export'

export interface ReminderCard {
  id: number
  title: string
  body: string
  buttons: { id: string; label: string }[]
}

export const api = {
  reminderCards: () => invoke<ReminderCard[]>('reminder_cards'),
  answerReminder: (id: number, action: string | null) => invoke<void>('answer_reminder', { id, action }),
  snapshot: () => invoke<Snapshot>('snapshot'),
  captureContext: () => invoke<CaptureContext>('capture_context'),
  hideCapture: (generation: number) => invoke<void>('hide_capture', { generation }),
  openCapture: (mode: CaptureMode = 'quick', generation?: number) => invoke<void>('open_capture', { mode, generation }),
  openTaskSwitch: (switchTaskId: number) => invoke<void>('open_capture', { mode: 'switch', switchTaskId }),
  openDashboard: (generation: number) => invoke<void>('open_dashboard_from_capture', { generation }),
  takeRoute: () => invoke<DashboardRoute | null>('take_dashboard_route'),
  startTask: (description: string, categoryId: number | null, captureKey: string, startedAt: number | null,
    switchTasks?: SwitchTaskSelection[], reference?: Reference | null) =>
    invoke<Entry>('start_task', { description, categoryId, captureKey, startedAt, switchTasks, reference, autoReference: reference === undefined }),
  recentTasks: () => invoke<Entry[]>('recent_tasks'),
  restartTask: (sourceId: number, captureKey: string) => invoke<Entry>('restart_task', { sourceId, captureKey }),
  track: (action: TrackingAction) => invoke<void>('track_work', { action }),
  workdaySummary: (date: string) => invoke<WorkdaySummary>('workday_summary', { date }),
  updateWorkSession: (session: WorkSession, startedAt: number, endedAt: number | null) =>
    invoke<void>('update_work_session', { session, startedAt, endedAt }),
  deleteWorkSession: (session: WorkSession) => invoke<void>('delete_work_session', { session }),
  entries: (query: EntryQuery) => invoke<Entry[]>('list_entries', { query }),
  saveEntry: (id: number | null, input: EntryInput) => invoke<Entry>('save_entry', { id, input }),
  deleteEntry: (id: number) => invoke<void>('delete_entry', { id }),
  review: (date: string) => invoke<Review>('day_review', { date }),
  monthReviews: (month: string) => invoke<Review[]>('month_reviews', { month }),
  saveReview: (date: string, notes: string, action: ReviewAction) =>
    invoke<Review>('save_review', { date, notes, action }),
  saveCategory: (input: Omit<Category, 'id' | 'sortOrder'> & { id: number | null }) =>
    invoke<void>('save_category', { input }),
  reorderCategories: (ids: number[]) => invoke<void>('reorder_categories', { ids }),
  savePreferences: (settings: Settings) => invoke<Settings>('save_preferences', { settings }),
  setLaunchAtLogin: (enabled: boolean) => invoke<void>('set_launch_at_login', { enabled }),
  transfer: (action: Transfer) => invoke<string | null>('transfer_data', { action }),
  testNotification: () => invoke<void>('test_notification'),
  quit: () => invoke<void>('quit_worklog'),
}

export function errorText(error: unknown) {
  return error instanceof Error ? error.message : String(error)
}
