// Load the page styles even when WebGL cannot start.
import './cottage.css'

void import('./main').catch(() => {
  const notice = document.querySelector<HTMLElement>('#notice')!
  notice.hidden = false
  notice.querySelector('a')?.focus()
})
