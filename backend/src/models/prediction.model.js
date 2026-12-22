import mongoose from "mongoose";
import { PREDICTION_BUCKETS } from "../constants.js";

const predictionSchema = new mongoose.Schema(
    {
        matchId: {
            type: String,
            required: true,
        },
        userId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            required: true,
        },
        innings: {
            type: Number,
            required: true,
            min: 1,
        },
        over: {
            type: Number,
            required: true,
            min: 1,
        },
        bucket: {
            type: String,
            enum: PREDICTION_BUCKETS,
            required: true,
        },
        actualBucket: {
            type: String,
            enum: [...PREDICTION_BUCKETS, null],
            default: null,
        },
        points: {
            type: Number,
            default: 0,
            min: 0,
        },
        status: {
            type: String,
            enum: ["pending", "scored"],
            default: "pending",
        },
    },
    {
        timestamps: true,
        versionKey: false,
    }
);

// Database level par bhi ek user ki ek over mein duplicate prediction rokta hai.
predictionSchema.index(
    { matchId: 1, innings: 1, over: 1, userId: 1 },
    { unique: true, name: "one_prediction_per_user_per_over" }
);

predictionSchema.index({ matchId: 1, points: -1 });

const Prediction = mongoose.model("Prediction", predictionSchema);

export default Prediction;