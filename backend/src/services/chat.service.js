import Chat from "../models/chat.model.js";
import Match from "../models/match.model.js";

import { ApiError } from "../utils/ApiError.js";
import { moderateChatMessage } from "./moderation.service.js";
import { broadcastChatMessage } from "../sockets/broadcast.js";

const toPublicChatMessage = (chat) => ({
    id: chat._id.toString(),
    matchId: chat.matchId,
    userId: chat.userId.toString(),
    name: chat.userName,
    text: chat.text,
    createdAt: chat.createdAt,
});

export const createChatMessage = async ({ matchId, user, text }) => {
    const matchExists = await Match.exists({ matchId });

    if (!matchExists) {
        throw new ApiError(404, "Match not found");
    }

    // Moderate before saving or broadcasting.
    await moderateChatMessage(text);

    const savedChat = await Chat.create({
        matchId,
        userId: user._id,
        userName: user.name,
        text,
    });

    const publicMessage = toPublicChatMessage(savedChat);

    // Broadcast only after the moderated message has been saved.
    broadcastChatMessage(matchId, publicMessage);

    return publicMessage;
};

export const getRecentChatMessages = async (matchId, limit) => {
    const matchExists = await Match.exists({ matchId });

    if (!matchExists) {
        throw new ApiError(404, "Match not found");
    }

    const chats = await Chat.find({ matchId })
        .sort({ createdAt: -1, _id: -1 })
        .limit(limit)
        .lean();

    // Return oldest-to-newest so the client can display messages naturally.
    return chats.reverse().map(toPublicChatMessage);
};