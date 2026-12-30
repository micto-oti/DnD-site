import React from "react";
import ReactDOM from "react-dom/client";
import { BrowserRouter } from "react-router-dom";

import App from "@/App";

import "./index.css";
import "./styles/inter.css";
import "./styles/theme.css";
import "./styles/controls.css";

const rootElement = document.getElementById("root");

if (!rootElement)
{
    throw new Error("Root element #root not found in index.html");
}

ReactDOM.createRoot(rootElement).render(
    <React.StrictMode>
        <BrowserRouter>
            <App />
        </BrowserRouter>
    </React.StrictMode>,
);