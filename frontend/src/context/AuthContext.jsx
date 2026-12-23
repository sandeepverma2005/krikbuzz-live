import { createContext, useState } from "react";

import { loginUser, signupUser } from "../services/auth.service.js";
import {
    TOKEN_STORAGE_KEY,
    USER_STORAGE_KEY,
} from "../utils/constants.js";

export const AuthContext = createContext(null);

const readSavedUser = () => {
    try {
        const savedUser = localStorage.getItem(USER_STORAGE_KEY);
        return savedUser ? JSON.parse(savedUser) : null;
    } catch {
        localStorage.removeItem(USER_STORAGE_KEY);
        return null;
    }
};

export const AuthProvider = ({ children }) => {
    const [user, setUser] = useState(readSavedUser);
    const [token, setToken] = useState(() =>
        localStorage.getItem(TOKEN_STORAGE_KEY)
    );

    const saveSession = (data) => {
        localStorage.setItem(TOKEN_STORAGE_KEY, data.token);
        localStorage.setItem(USER_STORAGE_KEY, JSON.stringify(data.user));

        setToken(data.token);
        setUser(data.user);
    };

    const signup = async (formData) => {
        const data = await signupUser(formData);
        saveSession(data);
        return data.user;
    };

    const login = async (formData) => {
        const data = await loginUser(formData);
        saveSession(data);
        return data.user;
    };

    const logout = () => {
        localStorage.removeItem(TOKEN_STORAGE_KEY);
        localStorage.removeItem(USER_STORAGE_KEY);

        setToken(null);
        setUser(null);
    };

    return (
        <AuthContext.Provider
            value={{
                user,
                token,
                isLoggedIn: Boolean(token),
                signup,
                login,
                logout,
            }}
        >
            {children}
        </AuthContext.Provider>
    );
};