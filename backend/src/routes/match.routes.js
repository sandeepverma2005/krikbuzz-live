import { Router } from "express";

import {
    getMatches,
    getMatchBalls,
    simulateMatch,
} from "../controllers/match.controller.js";

import { verifyJWT } from "../middlewares/auth.middleware.js";
import { requireAdmin } from "../middlewares/admin.middleware.js";

const router = Router();

router.route("/").get(getMatches);
router.route("/:id/balls").get(getMatchBalls);

// Only authenticated admins can manually generate a delivery.
router.route("/:id/simulate").post(verifyJWT, requireAdmin, simulateMatch);

export default router;