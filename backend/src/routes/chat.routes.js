import { Router } from "express";

import {
    createChatMessage,
    getChatMessages,
} from "../controllers/chat.controller.js";

import { verifyJWT } from "../middlewares/auth.middleware.js";
import { chatRateLimit } from "../middlewares/rateLimit.middleware.js";
import { validateChatMessage } from "../middlewares/validate.middleware.js";

const router = Router();

router.route("/:id/chat").get(getChatMessages);

router
    .route("/:id/chat")
    .post(
        verifyJWT,
        validateChatMessage,
        chatRateLimit,
        createChatMessage
    );

export default router;