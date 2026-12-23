import api from "./api.js";

export const fetchMatches = async (signal) => {
    const { data } = await api.get("/matches", { signal });
    return data.matches || [];
};

export const fetchMatchBalls = async (matchId, since = 0, signal) => {
    const { data } = await api.get(
        `/matches/${encodeURIComponent(matchId)}/balls`,
        {
            params: { since },
            signal,
        }
    );

    return data.balls || [];
};

export const createPrediction = async (matchId, prediction) => {
    const { data } = await api.post(
        `/matches/${encodeURIComponent(matchId)}/predictions`,
        prediction
    );

    return data.prediction;
};

export const fetchLeaderboard = async (matchId) => {
    const { data } = await api.get(
        `/matches/${encodeURIComponent(matchId)}/leaderboard`
    );

    return data.leaderboard || [];
};

export const askMatchQuestion = async (matchId, question) => {
    const { data } = await api.post(
        `/matches/${encodeURIComponent(matchId)}/ask`,
        { question }
    );

    return data;
};