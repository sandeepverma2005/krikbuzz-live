import axios from "axios";
import { TOKEN_STORAGE_KEY } from "../utils/constants.js";

const api = axios.create({
    baseURL:
        import.meta.env.VITE_API_BASE_URL ||
        "http://localhost:8000/api",
    timeout: 15000,
    headers: {
        "Content-Type": "application/json",
    },
});

// Agar token available hai toh protected API requests ke saath bhejo.
api.interceptors.request.use((config) => {
    const token = localStorage.getItem(TOKEN_STORAGE_KEY);

    if (token) {
        config.headers.Authorization = `Bearer ${token}`;
    }

    return config;
});

export const getErrorMessage = (error, fallback = "Something went wrong") =>
    error.response?.data?.message || error.message || fallback;

export default api;