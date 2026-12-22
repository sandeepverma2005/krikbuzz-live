import { Router } from "express";

import {
    askMatch,
    getInningsSummaries,
} from "../controllers/ai.controller.js";

import { validateAskQuestion } from "../middlewares/validate.middleware.js";

const router = Router();

router.route("/:id/ask").post(validateAskQuestion, askMatch);
router.route("/:id/summaries").get(getInningsSummaries);

export default router;