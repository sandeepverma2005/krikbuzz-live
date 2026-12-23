const Leaderboard = ({
    entries,
    loading,
    error,
    currentUserId,
}) => {
    return (
        <section className="rounded-3xl border border-white/10 bg-[#111612]">
            <div className="border-b border-white/10 px-5 py-4">
                <h2 className="font-semibold text-white">Leaderboard</h2>
                <p className="mt-1 text-xs text-zinc-500">
                    Points from over predictions
                </p>
            </div>

            {loading && (
                <p className="p-5 text-sm text-zinc-400" role="status">
                    Loading leaderboard…
                </p>
            )}

            {!loading && error && (
                <p className="p-5 text-sm text-red-300" role="alert">
                    {error}
                </p>
            )}

            {!loading && !error && entries.length === 0 && (
                <p className="p-5 text-sm text-zinc-400">
                    No predictions scored yet.
                </p>
            )}

            {!loading && !error && entries.length > 0 && (
                <ol className="divide-y divide-white/[0.06] px-5">
                    {entries.slice(0, 10).map((entry) => {
                        const isCurrentUser =
                            String(entry.userId) === String(currentUserId);

                        return (
                            <li
                                key={entry.userId}
                                className="flex items-center gap-3 py-3"
                            >
                                <span className="w-7 text-sm font-semibold text-zinc-500">
                                    {entry.rank}
                                </span>

                                <span
                                    className={`min-w-0 flex-1 truncate text-sm ${
                                        isCurrentUser
                                            ? "font-semibold text-lime-300"
                                            : "text-zinc-200"
                                    }`}
                                >
                                    {entry.name}
                                    {isCurrentUser && " (you)"}
                                </span>

                                <span className="shrink-0 text-sm font-semibold text-white">
                                    {entry.points} pts
                                </span>
                            </li>
                        );
                    })}
                </ol>
            )}
        </section>
    );
};

export default Leaderboard;