import { mountFragranceCatalog } from './fragrances'

const root = document.querySelector<HTMLElement>('#collection')!
mountFragranceCatalog(root, { standalone: true })
