import express from "express";
import cors from "cors";
import helmet from "helmet";

import { ApiError } from "./utils/ApiError.js";
import { errorHandler } from "./middlewares/error.middleware.js";

import healthcheckRouter from "./routes/healthcheck.routes.js";

const app = express();

// Security
app.disable("x-powered-by");

app.use(helmet());

// CORS
app.use(
    cors({
        origin: process.env.CORS_ORIGIN || "http://localhost:5173",
        methods: ["GET", "POST", "PUT", "PATCH", "DELETE"],
        allowedHeaders: ["Content-Type", "Authorization"],
    })
);

// Body parsers
app.use(express.json({ limit: "16kb" }));

app.use(
    express.urlencoded({
        extended: true,
        limit: "16kb",
    })
);

// Routes
app.use("/api/health", healthcheckRouter);

// Handle unknown routes
app.use((req, res, next) => {
    next(new ApiError(404, "Route not found"));
});

// Global error handler
app.use(errorHandler);

export { app };