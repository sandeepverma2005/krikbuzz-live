import Ball from "../models/ball.model.js";

import {
    makeBallMessage,
    queueBallForClient,
    flushPendingBalls,
} from "./broadcast.js";

export const replayMissedBalls = async (ws, state) => {
    const balls = await Ball.find({
        matchId: state.matchId,
        seq: { $gt: state.lastSeq },
    })
        .sort({ seq: 1 })
        .lean();

    // Replay ke dauran naye live balls queue mein hi rahenge.
    for (const ball of balls) {
        queueBallForClient(ws, state, makeBallMessage(ball));
    }

    // History queue ho gayi; ab live aur replay balls seq order mein bhejo.
    state.replaying = false;
    flushPendingBalls(ws, state);
};