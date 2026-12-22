import Match from "../models/match.model.js";
import Ball from "../models/ball.model.js";
import Prediction from "../models/prediction.model.js";

import {
    MATCH_STATUS,
    PREDICTION_BUCKETS,
} from "../constants.js";

import { ApiError } from "../utils/ApiError.js";
import { withMatchLock } from "../utils/matchQueue.js";

export const getRunsBucket = (runs) => {
    if (runs <= 5) return "0-5";
    if (runs <= 10) return "6-10";
    return "11+";
};

export const getPredictionPoints = (predictedBucket, actualBucket) => {
    const predictedIndex = PREDICTION_BUCKETS.indexOf(predictedBucket);
    const actualIndex = PREDICTION_BUCKETS.indexOf(actualBucket);

    if (predictedIndex === -1 || actualIndex === -1) {
        return 0;
    }

    if (predictedIndex === actualIndex) {
        return 10;
    }

    if (Math.abs(predictedIndex - actualIndex) === 1) {
        return 3;
    }

    return 0;
};

// Tells the match API and frontend which over is currently open for predictions.
export const getPredictionWindow = async (match) => {
    if (!match || match.status !== MATCH_STATUS.LIVE) {
        return null;
    }

    const innings = Number(match.currentInnings) || 1;
    const teams = match.teams || [];

    if (teams.length === 0) {
        return null;
    }

    const battingIndex = (innings - 1) % teams.length;
    const battingTeam = teams[battingIndex];
    const score = match.score || {};

    const legalBalls = Number(score.legalBalls) || 0;
    const wickets = Number(score.wickets) || 0;
    const maxOvers = Number(match.maxOvers) || 20;
    const maxWickets = Math.max(
        1,
        (battingTeam?.players?.length || 11) - 1
    );

    const inningsIsComplete =
        legalBalls >= maxOvers * 6 || wickets >= maxWickets;

    if (inningsIsComplete) {
        return {
            innings: innings + 1,
            over: 1,
        };
    }

    const currentOver = Math.floor(legalBalls / 6) + 1;

    // Checking ball existence detects that an over has started even after a wide or no-ball.
    const currentOverHasStarted = await Ball.exists({
        matchId: match.matchId,
        innings,
        over: currentOver,
    });

    let nextOpenOver = currentOver + (currentOverHasStarted ? 1 : 0);

    if (nextOpenOver > maxOvers) {
        return {
            innings: innings + 1,
            over: 1,
        };
    }

    return {
        innings,
        over: nextOpenOver,
    };
};

export const submitMatchPrediction = async ({
    matchId,
    userId,
    innings,
    over,
    bucket,
}) => {
    if (!PREDICTION_BUCKETS.includes(bucket)) {
        throw new ApiError(400, "Invalid prediction bucket");
    }

    return withMatchLock(matchId, async () => {
        const match = await Match.findOne({ matchId }).lean();

        if (!match) {
            throw new ApiError(404, "Match not found");
        }

        if (match.status !== MATCH_STATUS.LIVE) {
            throw new ApiError(409, "Predictions are only open for a live match");
        }

        const requestedOverHasStarted = await Ball.exists({
            matchId,
            innings,
            over,
        });

        if (requestedOverHasStarted) {
            throw new ApiError(409, "Predictions for this over are locked");
        }

        const window = await getPredictionWindow(match);

        if (!window) {
            throw new ApiError(409, "There is no open prediction window");
        }

        if (innings !== window.innings || over !== window.over) {
            throw new ApiError(
                409,
                `Predictions are open for innings ${window.innings}, over ${window.over}`
            );
        }

        try {
            return await Prediction.create({
                matchId,
                userId,
                innings,
                over,
                bucket,
            });
        } catch (error) {
            if (error.code === 11000) {
                throw new ApiError(
                    409,
                    "You have already predicted for this over"
                );
            }

            throw error;
        }
    });
};

export const scoreOverPredictions = async (matchId, innings, over) => {
    const [overRuns] = await Ball.aggregate([
        {
            $match: {
                matchId,
                innings,
                over,
            },
        },
        {
            $group: {
                _id: null,
                totalRuns: { $sum: "$totalRuns" },
            },
        },
    ]);

    if (!overRuns) {
        return { actualBucket: null, scored: 0 };
    }

    const actualBucket = getRunsBucket(overRuns.totalRuns);

    const predictions = await Prediction.find({
        matchId,
        innings,
        over,
        status: "pending",
    })
        .select("_id bucket")
        .lean();

    if (predictions.length === 0) {
        return { actualBucket, scored: 0 };
    }

    const operations = predictions.map((prediction) => ({
        updateOne: {
            filter: {
                _id: prediction._id,
                status: "pending",
            },
            update: {
                $set: {
                    actualBucket,
                    points: getPredictionPoints(
                        prediction.bucket,
                        actualBucket
                    ),
                    status: "scored",
                },
            },
        },
    }));

    await Prediction.bulkWrite(operations, { ordered: false });

    return {
        actualBucket,
        scored: predictions.length,
    };
};