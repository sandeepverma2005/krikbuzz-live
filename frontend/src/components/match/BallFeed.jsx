import { useState } from "react";

function getOverLabel(ball) {
  if (ball.overLabel) return ball.overLabel;

  const ballNumber = ball.ballInOver ?? ball.ballNumber ?? ball.ball;

  if (ball.over != null && ballNumber != null) {
    return `${ball.over}.${ballNumber}`;
  }

  if (ball.over != null) return String(ball.over);
  if (ball.seq != null) return `#${ball.seq}`;

  return "Ball";
}

function getBallResult(ball) {
  if (ball.isWicket || ball.wicket || ball.dismissal) return "WICKET";

  const outcome = ball.outcome ?? ball.event;
  if (typeof outcome === "string" && outcome) return outcome;

  const runs =
    typeof ball.runs === "number"
      ? ball.runs
      : ball.runs?.total ?? ball.totalRuns;

  if (runs === 6) return "SIX";
  if (runs === 4) return "FOUR";
  if (runs === 0) return "DOT";
  if (typeof runs === "number") return `${runs} RUN${runs === 1 ? "" : "S"}`;

  return "BALL";
}

function getCommentary(ball) {
  const text =
    ball.aiCommentary ??
    ball.commentary ??
    ball.description ??
    ball.text;

  if (typeof text === "string" && text.trim()) return text;
  if (typeof text?.text === "string") return text.text;

  return "Ball recorded";
}

const VISIBLE_BALL_LIMIT = 12;

export function BallFeed({ balls = [], loading = false, error = null }) {
  const [showAll, setShowAll] = useState(false);
  const ballList = Array.isArray(balls) ? balls : [];
  const visibleBalls = showAll
    ? ballList
    : ballList.slice(0, VISIBLE_BALL_LIMIT);

  return (
    <section
      className="rounded-2xl border border-white/10 bg-zinc-900 p-4 sm:p-5"
      aria-label="Live ball feed"
    >
      <div className="mb-4 flex items-center justify-between gap-2">
        <h2 className="text-lg font-semibold text-white">Ball-by-ball</h2>
        <div className="flex items-center gap-3">
          {ballList.length > VISIBLE_BALL_LIMIT && (
            <button
              type="button"
              onClick={() => setShowAll((prev) => !prev)}
              className="text-xs text-lime-300 underline"
            >
              {showAll
                ? `Latest ${VISIBLE_BALL_LIMIT}`
                : `Show all (${ballList.length})`}
            </button>
          )}
          <span className="flex items-center gap-2 text-xs text-zinc-400">
            <span className="h-2 w-2 animate-pulse rounded-full bg-lime-400" />
            LIVE
          </span>
        </div>
      </div>

      {loading && (
        <p className="py-6 text-center text-sm text-zinc-400" role="status">
          Loading ball feed…
        </p>
      )}

      {!loading && error && (
        <p className="py-6 text-center text-sm text-red-400" role="alert">
          {typeof error === "string" ? error : "Could not load the ball feed."}
        </p>
      )}

      {!loading && !error && ballList.length === 0 && (
        <p className="py-6 text-center text-sm text-zinc-400">
          No balls have been bowled yet.
        </p>
      )}

      {!loading && !error && ballList.length > 0 && (
        <div className="h-[30rem] overflow-y-auto pr-1">
          <ol className="space-y-3">
            {visibleBalls.map((ball, index) => {
              const isWicket = Boolean(
                ball.isWicket || ball.wicket || ball.dismissal
              );
              const result = getBallResult(ball);

              return (
                <li
                  key={ball.seq ?? ball._id ?? index}
                  className="flex min-h-[4.25rem] items-center gap-3 rounded-xl border border-white/5 bg-black/20 p-3"
                >
                  <div className="min-w-12 text-xs font-medium text-zinc-500">
                    {getOverLabel(ball)}
                  </div>

                  <span
                    className={`flex h-8 min-w-12 items-center justify-center rounded-lg px-2 text-xs font-bold ${
                      isWicket
                        ? "bg-red-500/15 text-red-400"
                        : result === "FOUR" || result === "SIX"
                          ? "bg-lime-400/15 text-lime-300"
                          : "bg-white/10 text-zinc-200"
                    }`}
                  >
                    {result}
                  </span>

                  <p className="min-w-0 flex-1 text-sm leading-6 text-zinc-300">
                    {getCommentary(ball)}
                  </p>
                </li>
              );
            })}
          </ol>
        </div>
      )}
    </section>
  );
}

export default BallFeed;
    </section>
  );
}

export default BallFeed;
