import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";

import useAuth from "../hooks/useAuth.js";
import { getErrorMessage } from "../services/api.js";

const Signup = () => {
    const { signup } = useAuth();
    const navigate = useNavigate();

    const [name, setName] = useState("");
    const [email, setEmail] = useState("");
    const [password, setPassword] = useState("");
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState("");

    const handleSubmit = async (event) => {
        event.preventDefault();
        setError("");
        setLoading(true);

        try {
            await signup({ name, email, password });
            navigate("/", { replace: true });
        } catch (requestError) {
            setError(getErrorMessage(requestError, "Could not create account"));
        } finally {
            setLoading(false);
        }
    };

    return (
        <main className="mx-auto flex min-h-[calc(100vh-73px)] max-w-7xl items-center justify-center px-4 py-10">
            <section className="w-full max-w-md rounded-2xl border border-white/10 bg-[#111612] p-6 sm:p-8">
                <p className="text-sm font-semibold uppercase tracking-[0.2em] text-lime-300">
                    Join the fans
                </p>

                <h1 className="mt-3 text-2xl font-bold text-white">
                    Create your account
                </h1>

                <form onSubmit={handleSubmit} className="mt-7 space-y-5">
                    <div>
                        <label
                            htmlFor="name"
                            className="mb-2 block text-sm text-zinc-300"
                        >
                            Name
                        </label>

                        <input
                            id="name"
                            type="text"
                            autoComplete="name"
                            required
                            minLength={2}
                            maxLength={50}
                            value={name}
                            onChange={(event) => setName(event.target.value)}
                            className="w-full rounded-xl border border-white/10 bg-black/20 px-4 py-3 text-white"
                            placeholder="Your name"
                        />
                    </div>

                    <div>
                        <label
                            htmlFor="signup-email"
                            className="mb-2 block text-sm text-zinc-300"
                        >
                            Email address
                        </label>

                        <input
                            id="signup-email"
                            type="email"
                            autoComplete="email"
                            required
                            value={email}
                            onChange={(event) => setEmail(event.target.value)}
                            className="w-full rounded-xl border border-white/10 bg-black/20 px-4 py-3 text-white"
                            placeholder="you@example.com"
                        />
                    </div>

                    <div>
                        <label
                            htmlFor="signup-password"
                            className="mb-2 block text-sm text-zinc-300"
                        >
                            Password
                        </label>

                        <input
                            id="signup-password"
                            type="password"
                            autoComplete="new-password"
                            required
                            minLength={8}
                            value={password}
                            onChange={(event) => setPassword(event.target.value)}
                            className="w-full rounded-xl border border-white/10 bg-black/20 px-4 py-3 text-white"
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
                        {loading ? "Creating account..." : "Create account"}
                    </button>
                </form>

                <p className="mt-6 text-center text-sm text-zinc-400">
                    Already have an account?{" "}
                    <Link
                        to="/login"
                        className="font-medium text-lime-300 hover:text-lime-200"
                    >
                        Log in
                    </Link>
                </p>
            </section>
        </main>
    );
};

export default Signup;