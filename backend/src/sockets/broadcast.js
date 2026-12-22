import { toPublicBall } from "../services/match.service.js";

const OPEN = 1;
const MAX_BUFFERED_BYTES = 1024 * 1024;

const clientsByMatch = new Map();

export const makeBallMessage = (ball) => ({
    type: "ball",
    ...toPublicBall(ball),
});

export const addMatchClient = (matchId, ws, state) => {
    let clients = clientsByMatch.get(matchId);

    if (!clients) {
        clients = new Map();
        clientsByMatch.set(matchId, clients);
    }

    clients.set(ws, state);
};

export const removeMatchClient = (ws, state) => {
    if (!state) return;

    const clients = clientsByMatch.get(state.matchId);
    if (!clients) return;

    clients.delete(ws);

    if (clients.size === 0) {
        clientsByMatch.delete(state.matchId);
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

        // Wait if a sequence number is missing to preserve delivery order.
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

            // On reconnect, the client will resume replay from this sequence number.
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

    // Using a Map prevents duplicate sequence numbers.
    state.pendingBalls.set(message.seq, message);

    flushPendingBalls(ws, state);
};

export const broadcastBall = (ball) => {
    const clients = clientsByMatch.get(ball.matchId);

    if (!clients || clients.size === 0) return;

    const message = makeBallMessage(ball);

    for (const [ws, state] of clients) {
        queueBallForClient(ws, state, message);
    }
};

export const broadcastChatMessage = (matchId, message) => {
    const clients = clientsByMatch.get(matchId);

    if (!clients || clients.size === 0) {
        return;
    }

    const payload = JSON.stringify({
        type: "chat",
        message,
    });

    for (const [ws, state] of clients) {
        if (ws.readyState !== OPEN) {
            removeMatchClient(ws, state);
            continue;
        }

        if (ws.bufferedAmount > MAX_BUFFERED_BYTES) {
            removeMatchClient(ws, state);
            ws.close(1013, "Reconnect to receive updates");
            continue;
        }

        try {
            ws.send(payload, (error) => {
                if (error) {
                    removeMatchClient(ws, state);
                    ws.terminate();
                }
            });
        } catch {
            removeMatchClient(ws, state);
            ws.terminate();
        }
    }
};

export const broadcastCommentary = (matchId, update) => {
    const clients = clientsByMatch.get(matchId);

    if (!clients || clients.size === 0) {
        return;
    }

    const payload = JSON.stringify({
        type: "commentary",
        matchId,
        seq: update.seq,
        commentary: update.commentary,
        source: update.source,
    });

    for (const [ws, state] of clients) {
        if (ws.readyState !== OPEN) {
            removeMatchClient(ws, state);
            continue;
        }

        if (ws.bufferedAmount > MAX_BUFFERED_BYTES) {
            removeMatchClient(ws, state);
            ws.close(1013, "Reconnect to receive updates");
            continue;
        }

        try {
            ws.send(payload, (error) => {
                if (error) {
                    removeMatchClient(ws, state);
                    ws.terminate();
                }
            });
        } catch {
            removeMatchClient(ws, state);
            ws.terminate();
        }
    }
};