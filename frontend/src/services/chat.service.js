import api from "./api.js";

export const fetchChatHistory = async (matchId) => {
    const { data } = await api.get(
        `/matches/${encodeURIComponent(matchId)}/chat`,
        { params: { limit: 50 } }
    );

    return data.messages || [];
};

export const postChatMessage = async (matchId, text) => {
    const { data } = await api.post(
        `/matches/${encodeURIComponent(matchId)}/chat`,
        { text }
    );

    return data.message;
};