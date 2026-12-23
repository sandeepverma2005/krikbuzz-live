import { useCallback, useEffect, useState } from "react";

import {
    fetchChatHistory,
    postChatMessage,
} from "../services/chat.service.js";

import { getErrorMessage } from "../services/api.js";

const mergeMessages = (first = [], second = []) => {
    const byId = new Map();

    for (const message of [...first, ...second]) {
        if (message?.id) {
            byId.set(message.id, message);
        }
    }

    return [...byId.values()]
        .sort(
            (a, b) =>
                (Date.parse(a.createdAt) || 0) -
                (Date.parse(b.createdAt) || 0)
        )
        .slice(-100);
};

const useChat = (matchId) => {
    const [messages, setMessages] = useState([]);
    const [loading, setLoading] = useState(true);
    const [loadError, setLoadError] = useState("");
    const [sendError, setSendError] = useState("");
    const [sending, setSending] = useState(false);

    const refreshMessages = useCallback(
        async ({ showLoading = false } = {}) => {
            if (showLoading) setLoading(true);

            try {
                const history = await fetchChatHistory(matchId);

                setMessages((current) => mergeMessages(history, current));
                setLoadError("");
                return true;
            } catch (error) {
                setLoadError(
                    getErrorMessage(error, "Could not load chat messages")
                );
                return false;
            } finally {
                if (showLoading) setLoading(false);
            }
        },
        [matchId]
    );

    const receiveMessage = useCallback((message) => {
        setMessages((current) => mergeMessages(current, [message]));
    }, []);

    const sendMessage = useCallback(
        async (text) => {
            setSendError("");
            setSending(true);

            try {
                const message = await postChatMessage(matchId, text);

                // The WebSocket event may arrive too; mergeMessages avoids duplicates.
                receiveMessage(message);
                return true;
            } catch (error) {
                setSendError(
                    getErrorMessage(error, "Could not send chat message")
                );
                return false;
            } finally {
                setSending(false);
            }
        },
        [matchId, receiveMessage]
    );

    useEffect(() => {
        setMessages([]);
        setLoadError("");
        void refreshMessages({ showLoading: true });
    }, [matchId, refreshMessages]);

    return {
        messages,
        loading,
        loadError,
        sendError,
        sending,
        sendMessage,
        receiveMessage,
        refreshMessages,
    };
};

export default useChat;