import { StrictMode } from "react";
import { createRoot, hydrateRoot } from "react-dom/client";
import "./index.css";
import App from "./App.jsx";
const el = document.getElementById("root");
const app = <StrictMode><App /></StrictMode>;
if (el.firstElementChild) hydrateRoot(el, app); else createRoot(el).render(app);
