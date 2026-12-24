import "dotenv/config";
import { createServer } from "node:http";
import mongoose from "mongoose";

import { app } from "./app.js";
import connectDB from "./db/index.js";
import { closeRedis, connectRedis } from "./db/redis.js";
import { initializeMatchPubSub } from "./services/pubsub.service.js";
import { handleRemoteMatchEvent } from "./sockets/broadcast.js";

import {
    startMatchSimulator,
    stopMatchSimulator,
} from "./simulator/matchSimulator.js";

import {
    initializeWebSocket,
    closeWebSocketHub,
} from "./sockets/socket.js";

const PORT = Number(process.env.PORT) || 8000;
const server = createServer(app);

const startServer = async () => {
    try {
        await connectDB();
        await connectRedis();

        await initializeMatchPubSub(handleRemoteMatchEvent);
        initializeWebSocket(server);
        await startMatchSimulator();

        server.listen(PORT, () => {
            console.log(`Server running on port ${PORT}`);
            console.log(`Health API: http://localhost:${PORT}/api/health`);
            console.log(`WebSocket: ws://localhost:${PORT}/ws`);
        });
    } catch (error) {
        console.error("Server startup failed:", error.message);
        process.exit(1);
    }
};

server.on("error", (error) => {
    console.error("HTTP server error:", error.message);
    process.exit(1);
});

let shutdownStarted = false;

const shutdown = async (signal) => {
    if (shutdownStarted) return;
    shutdownStarted = true;

    console.log(`${signal} received. Closing server...`);

    const forceExitTimer = setTimeout(() => {
        process.exit(1);
    }, 10_000);
    forceExitTimer.unref();

    closeWebSocketHub();

    try {
        await stopMatchSimulator();
    } catch (error) {
        console.error("Could not stop match simulator:", error.message);
    }

    server.close(async () => {
        try {
            await closeRedis();
            await mongoose.disconnect();
            console.log("Redis disconnected");
            console.log("MongoDB disconnected");
            console.log("Server closed successfully");
            clearTimeout(forceExitTimer);
            process.exit(0);
        } catch (error) {
            console.error("Shutdown failed:", error.message);
            clearTimeout(forceExitTimer);
            process.exit(1);
        }
    });
};

process.once("SIGINT", () => {
    void shutdown("SIGINT");
});

process.once("SIGTERM", () => {
    void shutdown("SIGTERM");
});

startServer();