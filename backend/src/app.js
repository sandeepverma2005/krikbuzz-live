import express from "express";
import cors from "cors";
import helmet from "helmet";

import { ApiError } from "./utils/ApiError.js";
import { errorHandler } from "./middlewares/error.middleware.js";
import aiRouter from "./routes/ai.routes.js";
import healthcheckRouter from "./routes/healthcheck.routes.js";
import userRouter from "./routes/user.routes.js";
import matchRouter from "./routes/match.routes.js";
import predictionRouter from "./routes/prediction.routes.js";
import leaderboardRouter from "./routes/leaderboard.routes.js";
import chatRouter from "./routes/chat.routes.js";
import notificationRoutes from "./routes/notification.routes.js";
const app = express();

app.disable("x-powered-by");

app.use(helmet());

app.use(
    cors({
        origin: process.env.CORS_ORIGIN || "http://localhost:5173",
        methods: ["GET", "POST", "PUT", "PATCH", "DELETE"],
        allowedHeaders: ["Content-Type", "Authorization"],
    })
);

app.use(express.json({ limit: "16kb" }));
app.use(express.urlencoded({ extended: true, limit: "16kb" }));

app.use("/api/health", healthcheckRouter);
app.use("/api/auth", userRouter);
app.use("/api/matches", matchRouter);
app.use("/api/matches", predictionRouter);
app.use("/api/matches", leaderboardRouter);
app.use("/api/matches", chatRouter);
app.use("/api/matches", aiRouter);
app.use("/api/notifications", notificationRoutes);
app.use((req, res, next) => {
    next(new ApiError(404, "Route not found"));
});

app.use(errorHandler);

export { app };