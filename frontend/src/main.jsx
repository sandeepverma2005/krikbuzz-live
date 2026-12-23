import React from "react";
import ReactDOM from "react-dom/client";
import { BrowserRouter } from "react-router-dom";

import App from "./App.jsx";
import { AuthProvider } from "./context/AuthContext.jsx";
import "./index.css";

const registerAppServiceWorker = () => {
    if (!("serviceWorker" in navigator)) return;

    const baseUrl = new URL(import.meta.env.BASE_URL, window.location.origin);
    const workerPath = new URL("sw.js", baseUrl).pathname;

    const register = () => {
        navigator.serviceWorker.register(workerPath).catch((error) => {
            console.warn("Could not register the app service worker:", error);
        });
    };

    if (document.readyState === "complete") {
        void register();
    } else {
        window.addEventListener("load", register, { once: true });
    }
};

registerAppServiceWorker();

ReactDOM.createRoot(document.getElementById("root")).render(
    <React.StrictMode>
        <BrowserRouter>
            <AuthProvider>
                <App />
            </AuthProvider>
        </BrowserRouter>
    </React.StrictMode>
);