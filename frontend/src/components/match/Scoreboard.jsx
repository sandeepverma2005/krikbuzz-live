import { Radio } from "lucide-react";

const connectionLabels = {
    live: "Live updates connected",
    connecting: "Connecting to live updates",
    reconnecting: "Reconnecting",
    offline: "Offline — reconnecting",
    disconnected: "Live updates disconnected",
};

const Scoreboard = ({
    match,
    connectionStatus,
    isOfflineSnapshot = false,
}) => {
    const score = match.score || {};

    return (
        <section className="overflow-hidden rounded-3xl border border-white/10 bg-[#111612]">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 px-5 py-4 sm:px-7">
                <div>
                    <p className="text-sm text-zinc-400">{match.title}</p>
                    <p className="mt-1 text-xs text-zinc-500">
                        Innings {match.innings}
                    </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                    {match.status === "live" && (
                        <span className="rounded-full bg-red-500/10 px-3 py-1 text-xs font-semibold text-red-300">
                            LIVE
                        </span>
                    )}

                    {isOfflineSnapshot && (
                        <span
                            className="rounded-full bg-amber-400/10 px-3 py-1 text-xs font-semibold text-amber-300"
                            role="status"
                            title="Showing the latest score saved on this device."
                        >
                            SAVED OFFLINE
                        </span>
                    )}

                    <span
                        className="inline-flex items-center gap-2 rounded-full bg-white/5 px-3 py-1 text-xs text-zinc-300"
                        aria-live="polite"
                    >
                        <Radio size={13} aria-hidden="true" />
                        {connectionLabels[connectionStatus] || connectionStatus}
                    </span>
                </div>
            </div>

            <div className="p-5 sm:p-7">
                <div className="grid gap-3 sm:grid-cols-2">
                    {(match.teams || []).map((team) => {
                        const isBatting =
                            team.name === match.battingTeam?.name;

                        return (
                            <div
                                key={team.name}
                                className={`rounded-2xl border p-4 ${
                                    isBatting
                                        ? "border-lime-300/30 bg-lime-300/[0.06]"
                                        : "border-white/10 bg-black/10"
                                }`}
                            >
                                <div className="flex items-center justify-between gap-3">
                                    <div className="flex min-w-0 items-center gap-3">
                                        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-white/5 text-xs font-bold">
                                            {team.shortName}
                                        </span>

                                        <span className="truncate font-semibold text-white">
                                            {team.name}
                                        </span>
                                    </div>

                                    {isBatting && (
                                        <span className="text-xs text-lime-300">
                                            Batting
                                        </span>
                                    )}
                                </div>

                                {isBatting && (
                                    <p className="mt-4 text-sm text-zinc-400">
                                        Score shown below
                                    </p>
                                )}
                            </div>
                        );
                    })}
                </div>

                <div className="mt-6">
                    <p className="text-xs font-medium uppercase tracking-[0.18em] text-zinc-500">
                        {match.battingTeam?.name || "Batting team"}
                    </p>

                    <p className="mt-2 text-5xl font-bold tracking-tight text-white sm:text-6xl">
                        {score.runs ?? 0}
                        <span className="mx-1 text-zinc-500">/</span>
                        {score.wickets ?? 0}
                    </p>

                    <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-sm text-zinc-400">
                        <span>{score.overs ?? "0.0"} overs</span>
                        <span>Run rate {score.runRate ?? 0}</span>
                        <span>Sequence {match.lastSeq ?? 0}</span>
                    </div>
                </div>

                {match.previousInnings?.length > 0 && (
                    <div className="mt-6 border-t border-white/10 pt-4">
                        {match.previousInnings.map((innings) => (
                            <p
                                key={innings.innings}
                                className="text-sm text-zinc-400"
                            >
                                Innings {innings.innings}:{" "}
                                <span className="text-white">
                                    {innings.battingTeam}{" "}
                                    {innings.runs}/{innings.wickets}
                                </span>{" "}
                                ({innings.overs} ov)
                            </p>
                        ))}
                    </div>
                )}
            </div>
        </section>
    );
};

export default Scoreboard;