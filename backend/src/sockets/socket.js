import { WebSocketServer } from "ws";

import Match from "../models/match.model.js";
import { ApiError } from "../utils/ApiError.js";

import { addMatchClient, removeMatchClient } from "./broadcast.js";
import { replayMissedBalls } from "./replay.js";

const wss = new WebSocketServer({
    noServer: true,
    perMessageDeflate: false,
    maxPayload: 64 * 1024,
});

const clientStates = new WeakMap();

let isInitialized = false;
let isShuttingDown = false;
let heartbeatTimer = null;

const statusText = {
    400: "Bad Request",
    404: "Not Found",
    503: "Service Unavailable",
};

const rejectUpgrade = (socket, statusCode, message) => {
    if (socket.destroyed || !socket.writable) return;

    const body = JSON.stringify({ error: message });
    const status = statusText[statusCode] || "Error";

    socket.end(
        `HTTP/1.1 ${statusCode} ${status}\r\n` +
            "Connection: close\r\n" +
            "Content-Type: application/json\r\n" +
            `Content-Length: ${Buffer.byteLength(body)}\r\n` +
            "\r\n" +
            body
    );
};

const handleUpgrade = async (req, socket, head) => {
    if (isShuttingDown) {
        return rejectUpgrade(socket, 503, "WebSocket server is shutting down");
    }

    let url;

    try {
        url = new URL(req.url || "/", "http://localhost");
    } catch {
        return rejectUpgrade(socket, 400, "Invalid WebSocket URL");
    }

    if (url.pathname !== "/ws") {
        return rejectUpgrade(socket, 404, "WebSocket route not found");
    }

    const matchId = url.searchParams.get("matchId")?.trim();

    if (!matchId || matchId.length > 100) {
        return rejectUpgrade(socket, 400, "A valid matchId is required");
    }

    const rawSince = url.searchParams.get("since") ?? "0";

    if (!/^\d+$/.test(rawSince)) {
        return rejectUpgrade(socket, 400, "since must be a non-negative integer");
    }

    const since = Number(rawSince);

    if (!Number.isSafeInteger(since)) {
        return rejectUpgrade(socket, 400, "since is too large");
    }

    const matchExists = await Match.exists({ matchId });

    if (!matchExists) {
        return rejectUpgrade(socket, 404, "Match not found");
    }

    if (socket.destroyed) return;

    wss.handleUpgrade(req, socket, head, (ws) => {
        const state = {
            matchId,
            lastSeq: since,
            replaying: true,
            pendingBalls: new Map(),
        };

        clientStates.set(ws, state);
        addMatchClient(matchId, ws, state);

        wss.emit("connection", ws, req);
    });
};

export const initializeWebSocket = (server) => {
    if (isInitialized) return;

    isInitialized = true;

    server.on("upgrade", (req, socket, head) => {
        void handleUpgrade(req, socket, head).catch((error) => {
            console.error("WebSocket handshake failed:", error.message);
            rejectUpgrade(socket, 503, "WebSocket service is temporarily unavailable");
        });
    });

    wss.on("connection", (ws) => {
        const state = clientStates.get(ws);

        if (!state) {
            ws.close(1008, "Invalid connection");
            return;
        }

        ws.isAlive = true;

        ws.on("pong", () => {
            ws.isAlive = true;
        });

        ws.on("close", () => {
            removeMatchClient(ws, state);
        });

        ws.on("error", (error) => {
            console.error("WebSocket client error:", error.message);
            removeMatchClient(ws, state);
        });

        void replayMissedBalls(ws, state).catch((error) => {
            console.error("Could not replay match balls:", error.message);
            removeMatchClient(ws, state);

            if (ws.readyState === 1) {
                ws.close(1011, "Could not replay missed balls");
            } else {
                ws.terminate();
            }
        });
    });

    // Detect clients that lost their connection without sending a close frame.
    heartbeatTimer = setInterval(() => {
        for (const client of wss.clients) {
            if (client.isAlive === false) {
                client.terminate();
                continue;
            }

            client.isAlive = false;
            client.ping();
        }
    }, 30000);

    heartbeatTimer.unref();

    console.log("WebSocket hub is ready at /ws");
};

export const closeWebSocketHub = () => {
    if (isShuttingDown) return;

    isShuttingDown = true;

    if (heartbeatTimer) {
        clearInterval(heartbeatTimer);
        heartbeatTimer = null;
    }

    for (const client of wss.clients) {
        removeMatchClient(client, clientStates.get(client));
        client.terminate();
    }
};