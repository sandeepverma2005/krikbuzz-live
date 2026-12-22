import { asyncHandler } from "../utils/asyncHandler.js";
import { getMatchLeaderboard } from "../services/leaderboard.service.js";

const getLeaderboard = asyncHandler(async (req, res) => {
    const leaderboard = await getMatchLeaderboard(req.params.id);

    return res.status(200).json({ leaderboard });
});

export { getLeaderboard };