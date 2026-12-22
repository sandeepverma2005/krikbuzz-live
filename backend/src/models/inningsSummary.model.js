import mongoose from "mongoose";

const finalScoreSchema = new mongoose.Schema(
    {
        runs: { type: Number, required: true },
        wickets: { type: Number, required: true },
        overs: { type: String, required: true },
        legalBalls: { type: Number, required: true },
    },
    { _id: false }
);

const inningsSummarySchema = new mongoose.Schema(
    {
        matchId: {
            type: String,
            required: true,
            trim: true,
        },
        innings: {
            type: Number,
            required: true,
            min: 1,
        },
        battingTeam: {
            type: String,
            required: true,
        },
        summary: {
            type: String,
            required: true,
            maxlength: 1000,
        },
        highlights: {
            type: [String],
            required: true,
            validate: {
                validator: (items) => items.length === 3,
                message: "An innings summary must contain exactly 3 highlights",
            },
        },
        finalScore: {
            type: finalScoreSchema,
            required: true,
        },
        source: {
            type: String,
            enum: ["ai", "fallback"],
            required: true,
        },
    },
    {
        timestamps: true,
        versionKey: false,
    }
);

inningsSummarySchema.index(
    { matchId: 1, innings: 1 },
    { unique: true }
);

const InningsSummary = mongoose.model(
    "InningsSummary",
    inningsSummarySchema
);

export default InningsSummary;