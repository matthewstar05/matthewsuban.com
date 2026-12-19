export const NUDGE_HISTORY_KEY = 'island-nudge-v1'

interface NudgeHistory {
  welcome: boolean
  progress: boolean
  dismissals: number
  signedIn: boolean
}

let history: NudgeHistory = { welcome: false, progress: false, dismissals: 0, signedIn: false }

export function readNudgeHistory(): NudgeHistory {
  try { history = { ...history, ...JSON.parse(localStorage.getItem(NUDGE_HISTORY_KEY) ?? '{}') } }
  catch { /* keep it for this page if storage is unavailable */ }
  return history
}

export function rememberNudge(patch: Partial<NudgeHistory>): NudgeHistory {
  history = { ...readNudgeHistory(), ...patch }
  try { localStorage.setItem(NUDGE_HISTORY_KEY, JSON.stringify(history)) } catch { /* use memory */ }
  return history
}
