import { Router } from "express";
import {
    getVapidPublicKey,
    removePushSubscription,
    savePushSubscription,
} from "../controllers/notification.controller.js";
import { verifyJWT } from "../middlewares/auth.middleware.js";

const router = Router();

router.get("/public-key", getVapidPublicKey);
router.post("/subscribe", verifyJWT, savePushSubscription);
router.delete("/subscribe", verifyJWT, removePushSubscription);

export default router;