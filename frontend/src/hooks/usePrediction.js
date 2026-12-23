import { useCallback, useEffect, useState } from "react";

import {
    createPrediction,
    fetchLeaderboard,
} from "../services/match.service.js";

import { getErrorMessage } from "../services/api.js";

const usePrediction = (matchId, userId, match, lastBall) => {
    const [leaderboard, setLeaderboard] = useState([]);
    const [leaderboardLoading, setLeaderboardLoading] = useState(true);
    const [leaderboardError, setLeaderboardError] = useState("");
    const [submitting, setSubmitting] = useState(false);
    const [predictionError, setPredictionError] = useState("");
    const [submittedPrediction, setSubmittedPrediction] = useState(null);

    const windowInfo = match?.predictionWindow;
    const storageKey =
        userId && windowInfo
            ? `krikbuzz_prediction_${matchId}_${userId}_${windowInfo.innings}_${windowInfo.over}`
            : "";

    const refreshLeaderboard = useCallback(
        async ({ showLoading = false } = {}) => {
            if (showLoading) setLeaderboardLoading(true);

            try {
                const data = await fetchLeaderboard(matchId);
                setLeaderboard(data);
                setLeaderboardError("");
            } catch (error) {
                setLeaderboardError(
                    getErrorMessage(error, "Could not load leaderboard")
                );
            } finally {
                if (showLoading) setLeaderboardLoading(false);
            }
        },
        [matchId]
    );

    useEffect(() => {
        void refreshLeaderboard({ showLoading: true });

        const timer = setInterval(() => {
            void refreshLeaderboard();
        }, 15000);

        return () => clearInterval(timer);
    }, [refreshLeaderboard]);

    useEffect(() => {
        if (
            lastBall &&
            ((lastBall.isLegal && Number(lastBall.ballInOver) === 6) ||
                lastBall.isWicket)
        ) {
            void refreshLeaderboard();
        }
    }, [
        lastBall?.seq,
        lastBall?.ballInOver,
        lastBall?.isLegal,
        lastBall?.isWicket,
        refreshLeaderboard,
        lastBall,
    ]);

    useEffect(() => {
        setSubmittedPrediction(null);
        setPredictionError("");

        if (!storageKey) return;

        try {
            const saved = localStorage.getItem(storageKey);
            if (saved) setSubmittedPrediction(JSON.parse(saved));
        } catch {
            localStorage.removeItem(storageKey);
        }
    }, [storageKey]);

    const submitPrediction = useCallback(
        async (bucket) => {
            if (!userId) {
                setPredictionError("Log in to submit a prediction.");
                return false;
            }

            if (!windowInfo) {
                setPredictionError("There is no open prediction window.");
                return false;
            }

            setPredictionError("");
            setSubmitting(true);

            try {
                const prediction = await createPrediction(matchId, {
                    innings: windowInfo.innings,
                    over: windowInfo.over,
                    bucket,
                });

                setSubmittedPrediction(prediction);

                try {
                    if (storageKey) {
                        localStorage.setItem(
                            storageKey,
                            JSON.stringify(prediction)
                        );
                    }
                } catch {
                    // The prediction has already been safely stored by the API.
                }

                void refreshLeaderboard();
                return true;
            } catch (error) {
                setPredictionError(
                    getErrorMessage(error, "Could not submit prediction")
                );
                return false;
            } finally {
                setSubmitting(false);
            }
        },
        [matchId, refreshLeaderboard, storageKey, userId, windowInfo]
    );

    return {
        leaderboard,
        leaderboardLoading,
        leaderboardError,
        refreshLeaderboard,
        submitting,
        predictionError,
        submittedPrediction,
        submitPrediction,
    };
};

export default usePrediction;