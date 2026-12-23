import { Link } from "react-router-dom";
import { ArrowUpRight, Radio } from "lucide-react";

const MatchCard = ({ match }) => {
    const teams = match.teams || [];
    const score = match.score || {};
    const isLive = match.status === "live";

    return (
        <article className="overflow-hidden rounded-2xl border border-white/10 bg-[#111612] transition hover:border-lime-300/40">
            <div className="flex items-center justify-between border-b border-white/10 px-5 py-4">
                <p className="min-w-0 truncate text-sm text-zinc-400">
                    {match.title}
                </p>

                {isLive ? (
                    <span className="inline-flex shrink-0 items-center gap-2 rounded-full bg-red-500/10 px-3 py-1 text-xs font-semibold text-red-300">
                        <Radio size={13} aria-hidden="true" />
                        LIVE
                    </span>
                ) : (
                    <span className="shrink-0 rounded-full bg-white/5 px-3 py-1 text-xs text-zinc-400">
                        {match.status}
                    </span>
                )}
            </div>

            <div className="space-y-4 p-5">
                {teams.map((team) => {
                    const isBatting =
                        team.shortName === match.battingTeam?.shortName;

                    return (
                        <div
                            key={team.shortName}
                            className="flex items-center justify-between gap-4"
                        >
                            <div className="flex min-w-0 items-center gap-3">
                                <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-white/5 text-xs font-bold text-zinc-200">
                                    {team.shortName}
                                </span>

                                <span className="truncate font-medium text-white">
                                    {team.name}
                                </span>
                            </div>

                            {isBatting && (
                                <p className="shrink-0 text-right text-sm text-zinc-300">
                                    <span className="font-semibold text-white">
                                        {score.runs ?? 0}/{score.wickets ?? 0}
                                    </span>
                                    <span className="ml-2 text-zinc-500">
                                        ({score.overs ?? "0.0"} ov)
                                    </span>
                                </p>
                            )}
                        </div>
                    );
                })}

                {match.battingTeam && (
                    <p className="text-xs text-zinc-500">
                        {match.battingTeam.shortName} batting
                        <span className="mx-2">·</span>
                        Run rate {score.runRate ?? 0}
                    </p>
                )}

                <Link
                    to={`/matches/${match.id}`}
                    className="flex items-center justify-between rounded-xl bg-white/[0.04] px-4 py-3 text-sm font-medium text-lime-300 hover:bg-lime-300/10"
                    aria-label={`Open ${match.title}`}
                >
                    Open match centre
                    <ArrowUpRight size={16} aria-hidden="true" />
                </Link>
            </div>
        </article>
    );
};

export default MatchCard;