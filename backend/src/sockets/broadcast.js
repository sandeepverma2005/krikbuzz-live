import { toPublicBall } from "../services/match.service.js";
import { publishMatchEvent } from "../services/pubsub.service.js";

const OPEN = 1;
const MAX_BUFFERED_BYTES = 1024 * 1024;

const clientsByMatch = new Map();

const getMatchClients = (matchId) =>
    clientsByMatch.get(String(matchId));

export const makeBallMessage = (ball) => ({
    type: "ball",
    ...toPublicBall(ball),
});

export const addMatchClient = (matchId, ws, state) => {
    const key = String(matchId);
    let clients = clientsByMatch.get(key);

    if (!clients) {
        clients = new Map();
        clientsByMatch.set(key, clients);
    }

    clients.set(ws, state);
};

export const removeMatchClient = (ws, state) => {
    if (!state) return;

    const key = String(state.matchId);
    const clients = clientsByMatch.get(key);

    if (!clients) return;

    clients.delete(ws);

    if (clients.size === 0) {
        clientsByMatch.delete(key);
    }
};

export const flushPendingBalls = (ws, state) => {
    if (state.replaying) return;

    if (ws.readyState !== OPEN) {
        removeMatchClient(ws, state);
        return;
    }

    while (true) {
        const nextSeq = state.lastSeq + 1;
        const message = state.pendingBalls.get(nextSeq);

        // Wait for missing sequence numbers to preserve delivery order.
        if (!message) return;

        if (ws.bufferedAmount > MAX_BUFFERED_BYTES) {
            removeMatchClient(ws, state);
            ws.close(1013, "Reconnect to receive missed balls");
            return;
        }

        state.pendingBalls.delete(nextSeq);

        try {
            ws.send(JSON.stringify(message), (error) => {
                if (error) {
                    removeMatchClient(ws, state);
                    ws.terminate();
                }
            });

            // On reconnect, replay resumes after this sequence.
            state.lastSeq = nextSeq;
        } catch {
            removeMatchClient(ws, state);
            ws.terminate();
            return;
        }
    }
};

export const queueBallForClient = (ws, state, message) => {
    if (!Number.isSafeInteger(message.seq)) return;
    if (message.seq <= state.lastSeq) return;

    // Prevent duplicate deliveries for the same sequence.
    state.pendingBalls.set(message.seq, message);
    flushPendingBalls(ws, state);
};

const broadcastBallMessageLocally = (matchId, message) => {
    const clients = getMatchClients(matchId);

    if (!clients || clients.size === 0) return;

    for (const [ws, state] of clients) {
        queueBallForClient(ws, state, message);
    }
};

const sendToClient = (ws, state, serializedPayload) => {
    if (ws.readyState !== OPEN) {
        removeMatchClient(ws, state);
        return;
    }

    if (ws.bufferedAmount > MAX_BUFFERED_BYTES) {
        removeMatchClient(ws, state);
        ws.close(1013, "Reconnect to receive updates");
        return;
    }

    try {
        ws.send(serializedPayload, (error) => {
            if (error) {
                removeMatchClient(ws, state);
                ws.terminate();
            }
        });
    } catch {
        removeMatchClient(ws, state);
        ws.terminate();
    }
};

const broadcastJsonLocally = (matchId, payload) => {
    const clients = getMatchClients(matchId);

    if (!clients || clients.size === 0) return;

    const serializedPayload = JSON.stringify(payload);

    for (const [ws, state] of clients) {
        sendToClient(ws, state, serializedPayload);
    }
};

const publishToRedis = (event) => {
    void publishMatchEvent(event).catch((error) => {
        console.error(
            `[pubsub] Could not publish ${event.type} event:`,
            error.message
        );
    });
};

export const broadcastBall = (ball) => {
    const matchId = String(ball.matchId);
    const message = makeBallMessage(ball);

    // Same-instance clients receive the ball immediately.
    broadcastBallMessageLocally(matchId, message);

    // Other instances receive it through Redis Pub/Sub.
    publishToRedis({
        type: "ball",
        matchId,
        payload: message,
    });
};

export const broadcastChatMessage = (matchId, message) => {
    const key = String(matchId);

    broadcastJsonLocally(key, {
        type: "chat",
        message,
    });

    publishToRedis({
        type: "chat",
        matchId: key,
        payload: message,
    });
};

export const broadcastCommentary = (matchId, update) => {
    const key = String(matchId);
    const payload = {
        type: "commentary",
        matchId: key,
        seq: update.seq,
        commentary: update.commentary,
        source: update.source,
    };

    broadcastJsonLocally(key, payload);

    publishToRedis({
        type: "commentary",
        matchId: key,
        payload: update,
    });
};

// Redis subscriber calls this. These local-only helpers do not republish,
// so a remote event cannot loop back through Redis.
export const handleRemoteMatchEvent = (event) => {
    const matchId = String(event.matchId);
    const payload = event.payload;

    if (event.type === "ball") {
        if (payload.type !== "ball") return;

        if (!Number.isSafeInteger(payload.seq)) return;

        if (
            payload.matchId !== undefined &&
            String(payload.matchId) !== matchId
        ) {
            return;
        }

        broadcastBallMessageLocally(matchId, payload);
        return;
    }

    if (event.type === "chat") {
        broadcastJsonLocally(matchId, {
            type: "chat",
            message: payload,
        });
        return;
    }

    if (event.type === "commentary") {
        if (
            !Number.isSafeInteger(Number(payload.seq)) ||
            typeof payload.commentary !== "string"
        ) {
            return;
        }

        broadcastJsonLocally(matchId, {
            type: "commentary",
            matchId,
            seq: Number(payload.seq),
            commentary: payload.commentary,
            source: payload.source,
        });
    }
};