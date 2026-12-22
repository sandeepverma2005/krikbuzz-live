import { asyncHandler } from "../utils/asyncHandler.js";
import { submitMatchPrediction } from "../services/prediction.service.js";

const createPrediction = asyncHandler(async (req, res) => {
    const prediction = await submitMatchPrediction({
        matchId: req.params.id,
        userId: req.user._id,
        innings: req.body.innings,
        over: req.body.over,
        bucket: req.body.bucket,
    });

    return res.status(201).json({
        prediction: {
            id: prediction._id.toString(),
            matchId: prediction.matchId,
            innings: prediction.innings,
            over: prediction.over,
            bucket: prediction.bucket,
            points: prediction.points,
            status: prediction.status,
        },
    });
});

export { createPrediction };