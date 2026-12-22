import { ApiError } from "../utils/ApiError.js";
import { asyncHandler } from "../utils/asyncHandler.js";

import {
    createChatMessage as saveChatMessage,
    getRecentChatMessages,
} from "../services/chat.service.js";

const createChatMessage = asyncHandler(async (req, res) => {
    const message = await saveChatMessage({
        matchId: req.params.id,
        user: req.user,
        text: req.body.text,
    });

    return res.status(201).json({ message });
});

const getChatMessages = asyncHandler(async (req, res) => {
    const limit =
        req.query.limit === undefined ? 50 : Number(req.query.limit);

    if (!Number.isSafeInteger(limit) || limit < 1 || limit > 100) {
        throw new ApiError(400, "limit must be an integer between 1 and 100");
    }

    const messages = await getRecentChatMessages(req.params.id, limit);

    return res.status(200).json({ messages });
});

export { createChatMessage, getChatMessages };