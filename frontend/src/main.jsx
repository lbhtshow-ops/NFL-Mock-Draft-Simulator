import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import "./components/ui/ui.css";
import App from './App.jsx'
import { lbhtMemberAuth } from "./auth/lbhtApi.js";
import { consumeLBHTHandoff, hasLBHTHandoff } from "./auth/lbhtHandoff.js";
import "./styles/lbht-final-layer.css";
import "./styles/broadcast-tokens.css";
import "./styles/broadcast-restyle.css";

const rootElement = document.getElementById('root')

function renderApp() {
  createRoot(rootElement).render(
    <StrictMode>
      <App />
    </StrictMode>,
  )
}

// A member arriving from LBHT Members is signed in before the app starts. Everyone else starts at once.
if (hasLBHTHandoff()) {
  rootElement.innerHTML = '<p role="status" class="lbht-handoff-status">Signing you in…</p>'
  consumeLBHTHandoff(lbhtMemberAuth).finally(() => {
    rootElement.textContent = ''
    renderApp()
  })
} else {
  renderApp()
}
