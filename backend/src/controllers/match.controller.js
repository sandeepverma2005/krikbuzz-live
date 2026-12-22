import { ApiError } from "../utils/ApiError.js";
import { asyncHandler } from "../utils/asyncHandler.js";

import {
    getMatches as getMatchesFromDatabase,
    getBallsAfter,
    toPublicBall,
} from "../services/match.service.js";

import { simulateNextBall } from "../simulator/matchEngine.js";

const getMatches = asyncHandler(async (req, res) => {
    const matches = await getMatchesFromDatabase();

    return res.status(200).json({ matches });
});

const getMatchBalls = asyncHandler(async (req, res) => {
    const since =
        req.query.since === undefined ? 0 : Number(req.query.since);

    if (!Number.isSafeInteger(since) || since < 0) {
        throw new ApiError(400, "since must be a non-negative integer");
    }

    const balls = await getBallsAfter(req.params.id, since);

    // This response shape follows the required API contract.
    return res.status(200).json({ balls });
});

const simulateMatch = asyncHandler(async (req, res) => {
    const ball = await simulateNextBall(req.params.id);

    return res.status(201).json({
        ball: toPublicBall(ball),
    });
});

export { getMatches, getMatchBalls, simulateMatch };