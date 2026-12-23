import { useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";

import useAuth from "../hooks/useAuth.js";
import { getErrorMessage } from "../services/api.js";

const Login = () => {
    const { login } = useAuth();
    const navigate = useNavigate();
    const location = useLocation();

    const [email, setEmail] = useState("");
    const [password, setPassword] = useState("");
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState("");

    const handleSubmit = async (event) => {
        event.preventDefault();
        setError("");
        setLoading(true);

        try {
            await login({ email, password });

            const destination = location.state?.from || "/";
            navigate(destination, { replace: true });
        } catch (requestError) {
            setError(getErrorMessage(requestError, "Could not log in"));
        } finally {
            setLoading(false);
        }
    };

    return (
        <main className="mx-auto flex min-h-[calc(100vh-73px)] max-w-7xl items-center justify-center px-4 py-10">
            <section className="w-full max-w-md rounded-2xl border border-white/10 bg-[#111612] p-6 sm:p-8">
                <p className="text-sm font-semibold uppercase tracking-[0.2em] text-lime-300">
                    Welcome back
                </p>

                <h1 className="mt-3 text-2xl font-bold text-white">
                    Log in to Krikbuzz
                </h1>

                <p className="mt-2 text-sm text-zinc-400">
                    Join the match conversation and make your over predictions.
                </p>

                <form onSubmit={handleSubmit} className="mt-7 space-y-5">
                    <div>
                        <label
                            htmlFor="email"
                            className="mb-2 block text-sm text-zinc-300"
                        >
                            Email address
                        </label>

                        <input
                            id="email"
                            type="email"
                            autoComplete="email"
                            required
                            value={email}
                            onChange={(event) => setEmail(event.target.value)}
                            className="w-full rounded-xl border border-white/10 bg-black/20 px-4 py-3 text-white placeholder:text-zinc-600"
                            placeholder="you@example.com"
                        />
                    </div>

                    <div>
                        <label
                            htmlFor="password"
                            className="mb-2 block text-sm text-zinc-300"
                        >
                            Password
                        </label>

                        <input
                            id="password"
                            type="password"
                            autoComplete="current-password"
                            required
                            minLength={8}
                            value={password}
                            onChange={(event) => setPassword(event.target.value)}
                            className="w-full rounded-xl border border-white/10 bg-black/20 px-4 py-3 text-white placeholder:text-zinc-600"
                            placeholder="At least 8 characters"
                        />
                    </div>

                    {error && (
                        <p className="text-sm text-red-300" role="alert">
                            {error}
                        </p>
                    )}

                    <button
                        type="submit"
                        disabled={loading}
                        className="w-full rounded-xl bg-lime-300 px-4 py-3 font-semibold text-black hover:bg-lime-200 disabled:cursor-not-allowed disabled:opacity-60"
                    >
                        {loading ? "Logging in..." : "Log in"}
                    </button>
                </form>

                <p className="mt-6 text-center text-sm text-zinc-400">
                    New to Krikbuzz?{" "}
                    <Link
                        to="/signup"
                        className="font-medium text-lime-300 hover:text-lime-200"
                    >
                        Create an account
                    </Link>
                </p>
            </section>
        </main>
    );
};

export default Login;