import mongoose from "mongoose";
import { EXTRA_TYPES } from "../constants.js";

const ballSchema = new mongoose.Schema(
    {
        matchId: {
            type: String,
            required: true,
        },
        seq: {
            type: Number,
            required: true,
            min: 1,
        },
        innings: {
            type: Number,
            required: true,
        },

        // Over and ballInOver are 1-based. An illegal delivery does not
        // increase ballInOver because it is not a legal ball.
        over: {
            type: Number,
            required: true,
        },
        ballInOver: {
            type: Number,
            required: true,
        },

        battingTeam: {
            type: String,
            required: true,
        },
        bowlingTeam: {
            type: String,
            required: true,
        },
        batter: {
            type: String,
            required: true,
        },
        bowler: {
            type: String,
            required: true,
        },

        batterRuns: {
            type: Number,
            default: 0,
            min: 0,
        },
        extraRuns: {
            type: Number,
            default: 0,
            min: 0,
        },
        extraType: {
            type: String,
            enum: [...Object.values(EXTRA_TYPES), null],
            default: null,
        },
        totalRuns: {
            type: Number,
            required: true,
            min: 0,
        },
        isLegal: {
            type: Boolean,
            required: true,
        },
        isWicket: {
            type: Boolean,
            default: false,
        },
        wicketType: {
            type: String,
            default: null,
        },
        commentary: {
            type: String,
            required: true,
        },
        commentaryStatus: {
            type: String,
            enum: ["pending", "ai", "fallback"],
            default: "pending",
        },
        createdAt: {
            type: Date,
            default: Date.now,
        },
    },
    {
        versionKey: false,
    }
);

// A sequence number must be unique within one match.
ballSchema.index({ matchId: 1, seq: 1 }, { unique: true });
ballSchema.index({ matchId: 1, innings: 1, over: 1 });

const Ball = mongoose.model("Ball", ballSchema);

export default Ball;