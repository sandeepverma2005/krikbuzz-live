import { useEffect, useRef, useState } from "react";
import { buildMatchSocketUrl } from "../services/socket.service.js";

const useSocket = ({
    matchId,
    enabled,
    getLastSeq,
    onBall,
    onCommentary,
    onChat,
}) => {
    const [status, setStatus] = useState("disconnected");

    const callbacksRef = useRef({});
    callbacksRef.current = { onBall, onCommentary, onChat };

    const getLastSeqRef = useRef(getLastSeq);
    getLastSeqRef.current = getLastSeq;

    useEffect(() => {
        if (!enabled || !matchId) {
            setStatus("disconnected");
            return undefined;
        }

        let stopped = false;
        let socket = null;
        let reconnectTimer = null;
        let attempts = 0;

        const scheduleReconnect = () => {
            if (stopped) return;

            const delay =
                Math.min(1000 * 2 ** attempts, 15000) +
                Math.floor(Math.random() * 250);

            attempts += 1;
            setStatus(window.navigator.onLine ? "reconnecting" : "offline");

            clearTimeout(reconnectTimer);
            reconnectTimer = setTimeout(connect, delay);
        };

        const connect = () => {
            if (stopped) return;

            if (!window.navigator.onLine) {
                setStatus("offline");
                reconnectTimer = setTimeout(connect, 2000);
                return;
            }

            setStatus(attempts === 0 ? "connecting" : "reconnecting");

            try {
                const since = Number(getLastSeqRef.current?.()) || 0;
                socket = new WebSocket(buildMatchSocketUrl(matchId, since));
            } catch (error) {
                console.error("Could not open match WebSocket:", error.message);
                scheduleReconnect();
                return;
            }

            const currentSocket = socket;

            currentSocket.onopen = () => {
                if (stopped || socket !== currentSocket) return;

                attempts = 0;
                setStatus("live");
            };

            currentSocket.onmessage = (event) => {
                if (stopped || socket !== currentSocket) return;

                try {
                    const message = JSON.parse(event.data);
                    const handlers = callbacksRef.current;

                    if (message.type === "ball") {
                        handlers.onBall?.(message);
                    } else if (message.type === "commentary") {
                        handlers.onCommentary?.(message);
                    } else if (
                        message.type === "chat" &&
                        message.message
                    ) {
                        handlers.onChat?.(message.message);
                    }
                } catch {
                    console.warn("Received an invalid WebSocket message");
                }
            };

            currentSocket.onerror = () => {
                currentSocket.close();
            };

            currentSocket.onclose = () => {
                if (stopped || socket !== currentSocket) return;

                socket = null;
                scheduleReconnect();
            };
        };

        const handleOnline = () => {
            clearTimeout(reconnectTimer);

            if (
                socket &&
                (socket.readyState === WebSocket.OPEN ||
                    socket.readyState === WebSocket.CONNECTING)
            ) {
                return;
            }

            attempts = 0;
            connect();
        };

        const handleOffline = () => setStatus("offline");

        window.addEventListener("online", handleOnline);
        window.addEventListener("offline", handleOffline);

        connect();

        return () => {
            stopped = true;
            clearTimeout(reconnectTimer);
            window.removeEventListener("online", handleOnline);
            window.removeEventListener("offline", handleOffline);

            if (socket) {
                socket.onclose = null;
                socket.close(1000, "Match page closed");
            }

            socket = null;
        };
    }, [enabled, matchId]);

    return status;
};

export default useSocket;