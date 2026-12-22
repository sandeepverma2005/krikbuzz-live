import mongoose from "mongoose";
import { MATCH_STATUS } from "../constants.js";

const teamSchema = new mongoose.Schema(
    {
        name: {
            type: String,
            required: true,
        },
        shortName: {
            type: String,
            required: true,
        },
        players: {
            type: [String],
            required: true,
        },
    },
    { _id: false }
);

const scoreSchema = new mongoose.Schema(
    {
        runs: {
            type: Number,
            default: 0,
            min: 0,
        },
        wickets: {
            type: Number,
            default: 0,
            min: 0,
            max: 10,
        },
        legalBalls: {
            type: Number,
            default: 0,
            min: 0,
        },
    },
    { _id: false }
);

const inningsHistorySchema = new mongoose.Schema(
    {
        innings: Number,
        battingTeam: String,
        runs: Number,
        wickets: Number,
        legalBalls: Number,
    },
    { _id: false }
);

const matchSchema = new mongoose.Schema(
    {
        matchId: {
            type: String,
            required: true,
            unique: true,
            trim: true,
        },
        title: {
            type: String,
            required: true,
        },
        teams: {
            type: [teamSchema],
            required: true,
            validate: {
                validator: (teams) => teams.length === 2,
                message: "A match must have two teams",
            },
        },
        status: {
            type: String,
            enum: Object.values(MATCH_STATUS),
            default: MATCH_STATUS.UPCOMING,
        },
        currentInnings: {
            type: Number,
            default: 1,
            min: 1,
        },
        maxOvers: {
            type: Number,
            default: 20,
        },
        score: {
            type: scoreSchema,
            default: () => ({}),
        },
        inningsHistory: {
            type: [inningsHistorySchema],
            default: [],
        },

        // Next delivery gets this sequence number.
        nextSeq: {
            type: Number,
            default: 1,
            min: 1,
        },

        // These indexes keep track of the two current batters.
        strikerIndex: {
            type: Number,
            default: 0,
        },
        nonStrikerIndex: {
            type: Number,
            default: 1,
        },
        nextBatterIndex: {
            type: Number,
            default: 2,
        },
    },
    {
        timestamps: true,
        versionKey: false,
    }
);

const Match = mongoose.model("Match", matchSchema);

export default Match;