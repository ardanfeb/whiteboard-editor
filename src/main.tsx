import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './theme'
import './index.css'
import App from './App.tsx'
import { clearMeasureCache } from './measure'

const root = createRoot(document.getElementById('root')!)
const render = (key: number) =>
  root.render(
    <StrictMode>
      <App key={key} />
    </StrictMode>,
  )

// Layout measures text on a canvas, so wait for Outfit before the first render.
// If it's slow (or offline), render with the fallback and re-layout once it arrives.
const fontsReady = Promise.all(
  ['400', '500', '600', '700'].map((w) => document.fonts.load(`${w} 16px "Outfit"`)),
).then(() => document.fonts.ready)

let rendered = false
const timeout = new Promise((r) => setTimeout(r, 2500))
void Promise.race([fontsReady, timeout]).then(() => {
  rendered = true
  render(0)
})
void fontsReady.then(() => {
  if (!rendered) return
  if (document.fonts.check('16px "Outfit"')) {
    clearMeasureCache()
    render(1)
  }
})
