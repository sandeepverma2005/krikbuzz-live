import Match from "../models/match.model.js";
import Prediction from "../models/prediction.model.js";
import User from "../models/user.model.js";

import { ApiError } from "../utils/ApiError.js";

export const getMatchLeaderboard = async (matchId) => {
    const matchExists = await Match.exists({ matchId });

    if (!matchExists) {
        throw new ApiError(404, "Match not found");
    }

    const results = await Prediction.aggregate([
        {
            $match: { matchId },
        },
        {
            $group: {
                _id: "$userId",
                points: { $sum: "$points" },
                predictions: { $sum: 1 },
                scoredPredictions: {
                    $sum: {
                        $cond: [{ $eq: ["$status", "scored"] }, 1, 0],
                    },
                },
                correctPredictions: {
                    $sum: {
                        $cond: [
                            {
                                $and: [
                                    { $eq: ["$status", "scored"] },
                                    { $eq: ["$bucket", "$actualBucket"] },
                                ],
                            },
                            1,
                            0,
                        ],
                    },
                },
            },
        },
        {
            $sort: {
                points: -1,
                correctPredictions: -1,
                _id: 1,
            },
        },
        {
            $limit: 100,
        },
    ]);

    if (results.length === 0) {
        return [];
    }

    const users = await User.find({
        _id: { $in: results.map((result) => result._id) },
    })
        .select("name")
        .lean();

    const namesById = new Map(
        users.map((user) => [user._id.toString(), user.name])
    );

    const leaderboard = [];

    for (const result of results) {
        const userId = result._id.toString();
        const name = namesById.get(userId);

        // Deleted accounts are left out of the public leaderboard.
        if (!name) continue;

        leaderboard.push({
            rank: leaderboard.length + 1,
            userId,
            name,
            points: result.points,
            predictions: result.predictions,
            scoredPredictions: result.scoredPredictions,
            correctPredictions: result.correctPredictions,
        });
    }

    return leaderboard;
};