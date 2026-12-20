import '../shared/staleBuild'
import './account.css'
import { autoTier } from '../core/quality'
import { saveSettings, settings, systemReducedMotion } from '../core/settings'
import { mountAccountSettingsPage } from '../shared/accountSettings'
import { gateForumLinks, warmForumAccess } from '../shared/forumAccess'

const root = document.querySelector<HTMLElement>('#account-settings-root')!
const params = new URLSearchParams(location.search)
const bootQuality = settings.quality

gateForumLinks()
warmForumAccess()
mountAccountSettingsPage(root, {
  initialHash: location.hash,
  settings: {
    getMuted: () => settings.muted,
    setMuted: (muted) => { saveSettings({ muted }) },
    onChange: () => { /* Settings persist in localStorage; island & cottage apply them live on visit. */ },
    bootQuality,
    autoTier: autoTier(),
    systemReduce: systemReducedMotion(),
    urlQuality: params.get('q'),
  },
})
