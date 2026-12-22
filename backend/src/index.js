import "dotenv/config";
import { createServer } from "node:http";
import mongoose from "mongoose";

import { app } from "./app.js";
import connectDB from "./db/index.js";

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

const shutdown = (signal) => {
    console.log(`${signal} received. Closing server...`);

    stopMatchSimulator();
    closeWebSocketHub();

    server.close(async () => {
        try {
            await mongoose.disconnect();
            console.log("MongoDB disconnected");
            console.log("Server closed successfully");
            process.exit(0);
        } catch (error) {
            console.error("Shutdown failed:", error.message);
            process.exit(1);
        }
    });

    setTimeout(() => {
        process.exit(1);
    }, 10000).unref();
};

process.once("SIGINT", () => shutdown("SIGINT"));
process.once("SIGTERM", () => shutdown("SIGTERM"));

startServer();