import { Link } from "react-router-dom";

const BUCKETS = ["0-5", "6-10", "11+"];

const PredictionPanel = ({
    match,
    isLoggedIn,
    prediction,
}) => {
    const windowInfo = match.predictionWindow;
    const submitted = prediction.submittedPrediction;

    const submittedForThisWindow =
        submitted &&
        Number(submitted.innings) === Number(windowInfo?.innings) &&
        Number(submitted.over) === Number(windowInfo?.over);

    const canSubmit =
        isLoggedIn &&
        match.status === "live" &&
        Boolean(windowInfo) &&
        !submittedForThisWindow &&
        !prediction.submitting;

    return (
        <section className="rounded-3xl border border-white/10 bg-[#111612]">
            <div className="border-b border-white/10 px-5 py-4">
                <h2 className="font-semibold text-white">Predict the over</h2>
                <p className="mt-1 text-xs text-zinc-500">
                    Correct bucket: 10 points · Adjacent bucket: 3 points
                </p>
            </div>

            <div className="p-5">
                {!windowInfo ? (
                    <p className="text-sm text-zinc-400">
                        Predictions are currently closed.
                    </p>
                ) : (
                    <>
                        <p className="text-sm text-zinc-300">
                            Predict innings {windowInfo.innings}, over{" "}
                            {windowInfo.over}.
                        </p>

                        <div className="mt-4 grid grid-cols-3 gap-2">
                            {BUCKETS.map((bucket) => {
                                const isSelected =
                                    submittedForThisWindow &&
                                    submitted.bucket === bucket;

                                return (
                                    <button
                                        key={bucket}
                                        type="button"
                                        disabled={!canSubmit}
                                        onClick={() =>
                                            prediction.submitPrediction(bucket)
                                        }
                                        className={`rounded-xl border px-2 py-3 text-sm font-semibold transition ${
                                            isSelected
                                                ? "border-lime-300 bg-lime-300 text-black"
                                                : "border-white/10 bg-white/[0.03] text-white hover:border-lime-300/50 hover:bg-lime-300/5"
                                        } disabled:cursor-not-allowed disabled:opacity-50`}
                                        aria-label={`Predict ${bucket} runs`}
                                    >
                                        {bucket}
                                    </button>
                                );
                            })}
                        </div>

                        {submittedForThisWindow && (
                            <p className="mt-3 text-sm text-lime-300">
                                Prediction submitted: {submitted.bucket}
                            </p>
                        )}

                        {!isLoggedIn && (
                            <p className="mt-3 text-sm text-zinc-400">
                                <Link
                                    to="/login"
                                    className="font-medium text-lime-300 hover:text-lime-200"
                                >
                                    Log in
                                </Link>{" "}
                                to submit a prediction.
                            </p>
                        )}

                        {prediction.submitting && (
                            <p className="mt-3 text-sm text-zinc-400" role="status">
                                Submitting prediction…
                            </p>
                        )}

                        {prediction.predictionError && (
                            <p className="mt-3 text-sm text-red-300" role="alert">
                                {prediction.predictionError}
                            </p>
                        )}
                    </>
                )}
            </div>
        </section>
    );
};

export default PredictionPanel;