import { useEffect, useState } from "react";
import { RefreshCw } from "lucide-react";

import api from "../services/api.js";
import { getErrorMessage } from "../services/api.js";

import Loader from "../components/common/Loader.jsx";
import ErrorState from "../components/common/ErrorState.jsx";
import EmptyState from "../components/common/EmptyState.jsx";
import MatchCard from "../components/match/MatchCard.jsx";

const Home = () => {
    const [matches, setMatches] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const [retryCount, setRetryCount] = useState(0);

    useEffect(() => {
        const controller = new AbortController();

        const loadMatches = async () => {
            setLoading(true);
            setError("");

            try {
                const response = await api.get("/matches", {
                    signal: controller.signal,
                });

                setMatches(response.data.matches || []);
            } catch (requestError) {
                if (requestError.code !== "ERR_CANCELED") {
                    setError(
                        getErrorMessage(
                            requestError,
                            "Could not load matches. Check that the backend is running."
                        )
                    );
                }
            } finally {
                if (!controller.signal.aborted) {
                    setLoading(false);
                }
            }
        };

        loadMatches();

        return () => controller.abort();
    }, [retryCount]);

    return (
        <main className="mx-auto min-h-[calc(100vh-73px)] max-w-7xl px-4 py-8 sm:px-6 sm:py-12">
            <section className="mb-10 flex flex-col justify-between gap-5 sm:flex-row sm:items-end">
                <div>
                    <p className="text-sm font-semibold uppercase tracking-[0.22em] text-lime-300">
                        Match centre
                    </p>

                    <h1 className="mt-3 text-3xl font-bold tracking-tight text-white sm:text-5xl">
                        Cricket, as it happens.
                    </h1>

                    <p className="mt-3 max-w-xl text-sm leading-6 text-zinc-400 sm:text-base">
                        Follow the live score, every delivery and the fans
                        reacting together.
                    </p>
                </div>

                <button
                    type="button"
                    onClick={() => setRetryCount((count) => count + 1)}
                    className="inline-flex w-fit items-center gap-2 rounded-xl border border-white/10 px-4 py-2.5 text-sm text-zinc-300 hover:bg-white/5 hover:text-white"
                >
                    <RefreshCw size={15} aria-hidden="true" />
                    Refresh
                </button>
            </section>

            <section aria-labelledby="matches-heading">
                <div className="mb-4 flex items-center justify-between">
                    <h2
                        id="matches-heading"
                        className="text-lg font-semibold text-white"
                    >
                        Matches
                    </h2>

                    <span className="text-xs text-zinc-500">
                        {matches.length} {matches.length === 1 ? "match" : "matches"}
                    </span>
                </div>

                {loading && <Loader label="Loading matches..." />}

                {!loading && error && (
                    <ErrorState
                        message={error}
                        onRetry={() => setRetryCount((count) => count + 1)}
                    />
                )}

                {!loading && !error && matches.length === 0 && (
                    <EmptyState
                        title="No matches yet"
                        message="The demo match will appear here when the backend is running."
                    />
                )}

                {!loading && !error && matches.length > 0 && (
                    <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
                        {matches.map((match) => (
                            <MatchCard key={match.id} match={match} />
                        ))}
                    </div>
                )}
            </section>
        </main>
    );
};

export default Home;