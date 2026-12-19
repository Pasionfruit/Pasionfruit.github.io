// Minecraft server control dashboard — UI wiring only.
// All backend access goes through the centralized API module (./api).
import '../index.css'
import '../App.css'
import '../admin/admin.css'
import './minecraft.css'
import {
  ApiError,
  getRole,
  getServerLogs,
  getServerMetrics,
  getServerStatus,
  restartServer,
  startServer,
  stopServer,
  storedPassword,
  storePassword,
  type DownState,
  type Role,
  type ServerMetrics,
  type ServerStatus,
} from './api'

const POLL_INTERVAL_MS = 5000

// ── Elements ──────────────────────────────────────────────────────────────

function requireEl<T extends HTMLElement>(id: string): T {
  const el = document.getElementById(id)
  if (!el) throw new Error(`Missing element: #${id}`)
  return el as T
}

const statusEl = requireEl<HTMLElement>('server-status')
const playersEl = requireEl<HTMLElement>('server-players')
const versionEl = requireEl<HTMLElement>('server-version')
const bannerEl = requireEl<HTMLParagraphElement>('connectivity-banner')
const noteEl = requireEl<HTMLParagraphElement>('server-note')
const messageEl = requireEl<HTMLParagraphElement>('action-message')
const passwordForm = requireEl<HTMLFormElement>('password-form')
const passwordInput = requireEl<HTMLInputElement>('password-input')
const consoleCard = requireEl<HTMLElement>('console-card')
const consoleEl = requireEl<HTMLPreElement>('console-window')
const cpuEl = requireEl<HTMLElement>('metric-cpu')
const ramEl = requireEl<HTMLElement>('metric-ram')
const uptimeEl = requireEl<HTMLElement>('metric-uptime')
const startBtn = requireEl<HTMLButtonElement>('btn-start')
const restartBtn = requireEl<HTMLButtonElement>('btn-restart')
const stopBtn = requireEl<HTMLButtonElement>('btn-stop')
const lockBtn = requireEl<HTMLButtonElement>('btn-lock')

type ActionName = 'start' | 'restart' | 'stop'

const BUTTON_LABELS: Record<ActionName, { idle: string; busy: string }> = {
  start: { idle: 'Start Server', busy: 'Starting…' },
  restart: { idle: 'Restart Server', busy: 'Restarting…' },
  stop: { idle: 'Stop Server', busy: 'Stopping…' },
}

const DOWN: Record<DownState, { status: string; note: string }> = {
  'pc-off': {
    status: 'PC is off',
    note: 'The PC this server runs on is off or asleep. It can’t be started until the PC is back on.',
  },
  'manager-down': {
    status: 'PC not ready',
    note: 'The PC is on, but the part that starts the server isn’t running.',
  },
  unreachable: {
    status: 'Can’t reach the PC',
    note: 'Something is wrong between this page and the PC, so it may or may not be on.',
  },
}

// ── State ─────────────────────────────────────────────────────────────────

let backendReachable = false
let activeAction: ActionName | null = null
let isStarting = false
let lastStatus: ServerStatus | null = null
let lastLogSignature: string | null = null
/** What the entered password allows. Null until one has been accepted. */
let role: Role | null = null
let password = storedPassword()

function rememberPassword(value: string) {
  password = value
  storePassword(value)
}

function forgetPassword() {
  role = null
  rememberPassword('')
  lastLogSignature = null
  consoleEl.textContent = ''
}

// ── UI updates ────────────────────────────────────────────────────────────

function setBackendReachable(reachable: boolean) {
  backendReachable = reachable
  bannerEl.hidden = reachable
}

function setStatusValue(kind: 'online' | 'busy' | 'offline' | null, label: string) {
  statusEl.textContent = ''
  if (kind !== null) {
    const dot = document.createElement('span')
    dot.className = `status-dot status-dot--${kind}`
    dot.setAttribute('aria-hidden', 'true')
    statusEl.append(dot)
  }
  statusEl.append(label)
}

function downState(): DownState | null {
  const state = lastStatus?.state
  return state === 'pc-off' || state === 'manager-down' || state === 'unreachable' ? state : null
}

function setNote(text: string) {
  // Only touch it when it changes, so screen readers are not told again every poll.
  if (noteEl.textContent !== text) noteEl.textContent = text
  noteEl.hidden = !text
}

function renderStatus() {
  const down = backendReachable ? downState() : null
  setNote(down ? DOWN[down].note : '')

  if (!backendReachable) {
    setStatusValue(null, '—')
    playersEl.textContent = '— / —'
    versionEl.textContent = '—'
    return
  }

  if (down) {
    setStatusValue('offline', DOWN[down].status)
    playersEl.textContent = '— / —'
    versionEl.textContent = '—'
    return
  }

  if (lastStatus?.state === 'stopping') {
    setStatusValue('busy', 'Stopping...')
    playersEl.textContent = '— / —'
    versionEl.textContent = '—'
    return
  }

  if (lastStatus?.online) {
    setStatusValue('online', 'Online')
    playersEl.textContent = `${lastStatus.players ?? 0} / ${lastStatus.maxPlayers ?? '—'}`
    versionEl.textContent = lastStatus.version || '—'
    return
  }

  if (isStarting) {
    setStatusValue('busy', 'Starting...')
  } else {
    setStatusValue('offline', 'Server Offline')
  }
  playersEl.textContent = '— / —'
  versionEl.textContent = '—'
}

function renderMetrics(metrics: ServerMetrics | null) {
  if (!metrics) {
    cpuEl.textContent = '—'
    ramEl.textContent = '—'
    uptimeEl.textContent = '—'
    return
  }

  cpuEl.textContent = metrics.cpu != null ? `${metrics.cpu}%` : '—'
  ramEl.textContent =
    metrics.ramUsedGB != null && metrics.ramTotalGB != null
      ? `${metrics.ramUsedGB} / ${metrics.ramTotalGB} GB`
      : metrics.ramUsedGB != null
        ? `${metrics.ramUsedGB} GB`
        : '—'
  uptimeEl.textContent = metrics.uptime || '—'
}

function renderConsole(lines: string[]) {
  const signature = lines.join('\n')
  if (signature === lastLogSignature) return
  lastLogSignature = signature
  consoleEl.textContent = signature
  consoleEl.scrollTop = consoleEl.scrollHeight
}

function renderAccess() {
  const owner = role === 'owner'
  passwordForm.hidden = role !== null
  lockBtn.hidden = role === null
  restartBtn.hidden = !owner
  stopBtn.hidden = !owner
  consoleCard.hidden = !owner
}

function renderButtons() {
  const online = Boolean(lastStatus?.online)
  const transitioning = isStarting || lastStatus?.state === 'starting' || lastStatus?.state === 'stopping'
  const blocked = !backendReachable || activeAction !== null || downState() !== null

  // Start stays available while the server is offline; Stop/Restart need a
  // running server to act on. Nothing is actionable mid-transition.
  startBtn.disabled = blocked || transitioning || online || role === null
  restartBtn.disabled = blocked || transitioning || !online
  stopBtn.disabled = blocked || transitioning || !online

  const buttons: Array<[ActionName, HTMLButtonElement]> = [
    ['start', startBtn],
    ['restart', restartBtn],
    ['stop', stopBtn],
  ]
  for (const [action, button] of buttons) {
    button.textContent = activeAction === action ? BUTTON_LABELS[action].busy : BUTTON_LABELS[action].idle
  }
}

function describeError(error: unknown): string {
  if (error instanceof ApiError) {
    if (error.kind === 'timeout') return 'Request timed out — please try again.'
    if (error.kind === 'http') {
      if (error.code === 'wrong-password') return 'Wrong password.'
      if (error.code === 'owner-only') return 'That needs the owner’s password.'
      if (error.code === 'slow-down') return 'Too many tries. Wait a minute.'
      if (error.code === 'no-passwords-set') return 'Passwords haven’t been set up yet.'
      if (error.code === 'pc-off' || error.code === 'manager-down' || error.code === 'unreachable') {
        return DOWN[error.code].note
      }
      if (error.status === 429) return 'Please wait 30 seconds between server actions.'
      return `Server manager returned an error (${error.status ?? 'unknown'}).`
    }
    return 'Server manager unavailable.'
  }
  return 'Request failed — please try again.'
}

// ── Password ──────────────────────────────────────────────────────────────

async function unlock(candidate: string) {
  try {
    role = await getRole(candidate)
    rememberPassword(candidate)
    messageEl.textContent = ''
  } catch (error) {
    // Keep a saved password through a network hiccup; drop one that is wrong.
    if (error instanceof ApiError && error.code === 'wrong-password') forgetPassword()
    messageEl.textContent = describeError(error)
  }
  renderAccess()
  renderButtons()
}

// ── Refresh loop ──────────────────────────────────────────────────────────

async function refreshStatus() {
  try {
    const status = await getServerStatus()
    lastStatus = status
    if (status.state) {
      // Backend tracks transitions authoritatively once it reports a state.
      isStarting = status.state === 'starting'
    } else if (status.online) {
      isStarting = false
    }
    setBackendReachable(true)
  } catch {
    lastStatus = null
    setBackendReachable(false)
  }
  renderStatus()
  renderButtons()
}

async function refreshMetrics() {
  try {
    renderMetrics(await getServerMetrics())
  } catch {
    renderMetrics(null)
  }
}

async function refreshLogs() {
  if (role !== 'owner') return
  try {
    renderConsole(await getServerLogs(password))
  } catch {
    // Keep the last known log lines on transient failures.
  }
}

async function refreshAll() {
  // A saved password that could not be checked yet is tried again.
  if (password && role === null) await unlock(password)
  await Promise.allSettled([refreshStatus(), refreshMetrics(), refreshLogs()])
}

// ── Event handlers ────────────────────────────────────────────────────────

async function runAction(action: ActionName, requestFn: (password: string) => Promise<unknown>, onSuccess?: () => void) {
  if (activeAction !== null || !backendReachable || role === null) return
  activeAction = action
  renderButtons()
  messageEl.textContent = ''
  try {
    await requestFn(password)
    onSuccess?.()
    messageEl.textContent = `${BUTTON_LABELS[action].idle} request sent.`
  } catch (error) {
    if (error instanceof ApiError && error.code === 'wrong-password') forgetPassword()
    messageEl.textContent = describeError(error)
  } finally {
    activeAction = null
    renderAccess()
    renderStatus()
    renderButtons()
    void refreshAll()
  }
}

passwordForm.addEventListener('submit', (event) => {
  event.preventDefault()
  const candidate = passwordInput.value
  passwordInput.value = ''
  void unlock(candidate).then(refreshLogs)
})

lockBtn.addEventListener('click', () => {
  forgetPassword()
  messageEl.textContent = ''
  renderAccess()
  renderButtons()
})

startBtn.addEventListener('click', () => {
  void runAction('start', startServer, () => {
    isStarting = true
  })
})

restartBtn.addEventListener('click', () => {
  void runAction('restart', restartServer)
})

stopBtn.addEventListener('click', () => {
  if (!window.confirm('Stop the Minecraft server?')) return
  void runAction('stop', stopServer, () => {
    isStarting = false
  })
})

// ── Boot ──────────────────────────────────────────────────────────────────

renderAccess()
void refreshAll()
setInterval(() => {
  void refreshAll()
}, POLL_INTERVAL_MS)
