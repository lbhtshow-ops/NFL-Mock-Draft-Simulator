import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import "./components/ui/ui.css";
import App from './App.jsx'
import "./styles/lbht-final-layer.css";
import "./styles/broadcast-tokens.css";
import "./styles/broadcast-restyle.css";

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
