import type { Tier } from '../core/globals'
import type { Settings } from '../core/settings'

/** What the settings panel needs to know about this visit, beyond the saved settings. */
export interface SettingsContext {
  autoTier: Tier          // what "auto" picks on this device
  systemReduce: boolean   // the device asks for reduced motion
  urlQuality: string | null   // ?q= in the link, which overrides the setting for this visit
}

const opt = (value: string, label: string, current: string) =>
  `<option value="${value}"${value === current ? ' selected' : ''}>${label}</option>`
const radio = (name: string, value: string, label: string, current: string) =>
  `<label class="check"><input type="radio" name="${name}" value="${value}"${value === current ? ' checked' : ''} /> ${label}</label>`
const check = (name: string, label: string, on: boolean) =>
  `<label class="check"><input type="checkbox" name="${name}"${on ? ' checked' : ''} /> ${label}</label>`
const range = (name: string, label: string, v: number) =>
  `<label class="field"><span>${label}</span><input type="range" name="${name}" min="0" max="100" step="5" value="${Math.round(v * 100)}" /></label>`

export interface SettingsPanelOptions {
  /** Omit the outer heading when rendered inside a dialog or card that supplies its own. */
  bare?: boolean
  /** Override the subtitle under the heading (or above the form when `bare`). */
  lead?: string
}

/** The settings form: real form controls with labels; host applies and saves each change. */
export function settingsPanel(s: Settings, muted: boolean, c: SettingsContext, opts: SettingsPanelOptions = {}): string {
  const lead = opts.lead ?? 'Saved in this browser, for your next visit too.'
  const header = opts.bare
    ? `<p class="muted">${lead}</p>`
    : `<p class="eyebrow">the island</p><h2 id="panel-title">Settings</h2>
  <p class="muted">${lead}</p>`
  return `${header}
  <form id="settings-form" class="settings">
    <fieldset>
      <legend>Graphics</legend>
      <label class="field"><span>Quality</span>
        <select name="quality">
          ${opt('auto', `Auto (${c.autoTier} on this device)`, s.quality)}
          ${opt('low', 'Low: smoothest, for phones and older laptops', s.quality)}
          ${opt('medium', 'Medium', s.quality)}
          ${opt('high', 'High: most grass and leaves', s.quality)}
        </select>
      </label>
      <p class="field-note">The island reloads to change this.${c.urlQuality ? ` The link you opened sets <b>${c.urlQuality}</b> for this visit.` : ''}
        <button type="button" class="chip" data-reload hidden>Reload now</button></p>
    </fieldset>
    <fieldset>
      <legend>Motion</legend>
      <label class="field"><span>Camera and effects</span>
        <select name="motion">
          ${opt('system', `Follow my device (${c.systemReduce ? 'reduced' : 'full motion'})`, s.motion)}
          ${opt('reduce', 'Reduce motion', s.motion)}
          ${opt('full', 'Full motion', s.motion)}
        </select>
      </label>
      <p class="field-note">Reduced motion skips camera flights, the slow spin at the overview, the arcade and workshop screens' flicker and sliding panels.</p>
      ${check('intro', 'Fly up through the clouds when I arrive', s.intro)}
    </fieldset>
    <fieldset>
      <legend>Sound</legend>
      ${check('sound', 'Sound on', !muted)}
      ${range('volume', 'Volume', s.volume)}
      ${range('music', 'Music', s.music)}
      ${range('ambience', 'Nature', s.ambience)}
      ${range('effects', 'Clicks and swooshes', s.effects)}
    </fieldset>
    <fieldset>
      <legend>Time of day</legend>
      ${radio('time', 'clock', 'Follow my clock (sunrise 4–10 am, day 10 am–4 pm, sunset 4–7 pm, night)', s.time)}
      ${radio('time', 'day', 'Always day (bright sky)', s.time)}
      ${radio('time', 'sunrise', 'Always sunrise', s.time)}
      ${radio('time', 'sunset', 'Always sunset', s.time)}
      ${radio('time', 'night', 'Always night', s.time)}
      <p class="field-note">The time bubble on the island opens sunrise, daytime, sunset and night so you can switch right away.</p>
    </fieldset>
    <fieldset>
      <legend>Help</legend>
      ${check('hints', 'Show hints ("drag to look around", what a place does)', s.hints)}
      ${check('easyReel', 'Easier reeling when fishing (a bigger catch zone, calmer fish)', s.easyReel)}
    </fieldset>
    <p><button type="button" class="chip soft" data-reset>Reset to defaults</button></p>
  </form>`
}
