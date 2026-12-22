import { Router } from "express";

import { createPrediction } from "../controllers/prediction.controller.js";
import { verifyJWT } from "../middlewares/auth.middleware.js";
import { validatePrediction } from "../middlewares/validate.middleware.js";

const router = Router();

router
    .route("/:id/predictions")
    .post(verifyJWT, validatePrediction, createPrediction);

export default router;