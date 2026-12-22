import { ApiError } from "../utils/ApiError.js";
import { asyncHandler } from "../utils/asyncHandler.js";

import { answerMatchQuestion } from "../services/askMatch.service.js";
import { getMatchInningsSummaries } from "../services/summary.service.js";

const askMatch = asyncHandler(async (req, res) => {
    const answer = await answerMatchQuestion(
        req.params.id,
        req.body.question
    );

    // Required contract: { "answer": "..." }
    return res.status(200).json({ answer });
});

const getInningsSummaries = asyncHandler(async (req, res) => {
    let innings;

    if (req.query.innings !== undefined) {
        innings = Number(req.query.innings);

        if (!Number.isSafeInteger(innings) || innings < 1) {
            throw new ApiError(400, "innings must be a positive integer");
        }
    }

    const summaries = await getMatchInningsSummaries(
        req.params.id,
        innings
    );

    return res.status(200).json({ summaries });
});

export { askMatch, getInningsSummaries };