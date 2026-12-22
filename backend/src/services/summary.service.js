import Match from "../models/match.model.js";
import Ball from "../models/ball.model.js";
import InningsSummary from "../models/inningsSummary.model.js";

import { ApiError } from "../utils/ApiError.js";
import { formatOvers } from "./scorecard.service.js";
import { generateGeminiJson } from "../config/gemini.js";

const makeLine = (value, maxLength = 240) => {
    if (typeof value !== "string") {
        throw new Error("Summary text must be a string");
    }

    const line = value.replace(/\s+/g, " ").trim();

    if (!line || line.length > maxLength) {
        throw new Error("Summary text is empty or too long");
    }

    return line;
};

export const parseGeneratedSummary = (text, facts) => {
    let result;

    try {
        result = JSON.parse(text);
    } catch {
        throw new Error("Gemini returned invalid summary JSON");
    }

    if (
        !Array.isArray(result?.highlights) ||
        result.highlights.length !== 3
    ) {
        throw new Error("Gemini must return exactly three highlights");
    }

    const summary = makeLine(result.summary, 1000);
    const highlights = result.highlights.map((highlight) =>
        makeLine(highlight, 240)
    );

    // Numbers in the generated summary must be present in the stored facts.
    const factNumbers = new Set(
        JSON.stringify(facts).match(/\b\d+(?:\.\d+)?\b/g) || []
    );

    const outputNumbers =
        `${summary} ${highlights.join(" ")}`.match(/\b\d+(?:\.\d+)?\b/g) ||
        [];

    if (outputNumbers.some((number) => !factNumbers.has(number))) {
        throw new Error("Summary contains a number not present in the match data");
    }

    return { summary, highlights };
};

const buildInningsFacts = async (matchId, innings) => {
    const match = await Match.findOne({ matchId }).lean();

    if (!match) {
        throw new ApiError(404, "Match not found");
    }

    const inningsRecord = match.inningsHistory.find(
        (item) => item.innings === innings
    );

    if (!inningsRecord) {
        throw new ApiError(409, "This innings has not been completed yet");
    }

    const balls = await Ball.find({ matchId, innings })
        .sort({ seq: 1 })
        .lean();

    const batterRuns = new Map();
    const overRuns = new Map();
    const boundaries = [];
    const wickets = [];

    for (const ball of balls) {
        batterRuns.set(
            ball.batter,
            (batterRuns.get(ball.batter) || 0) + ball.batterRuns
        );

        overRuns.set(
            ball.over,
            (overRuns.get(ball.over) || 0) + ball.totalRuns
        );

        if (ball.batterRuns === 4 || ball.batterRuns === 6) {
            boundaries.push({
                batter: ball.batter,
                runs: ball.batterRuns,
                over: ball.over,
                ballInOver: ball.ballInOver,
            });
        }

        if (ball.isWicket) {
            wickets.push({
                batter: ball.batter,
                bowler: ball.bowler,
                wicketType: ball.wicketType,
                over: ball.over,
                ballInOver: ball.ballInOver,
            });
        }
    }

    const topScorers = [...batterRuns.entries()]
        .map(([name, runs]) => ({ name, runs }))
        .sort((a, b) => b.runs - a.runs)
        .slice(0, 3);

    const highestScoringOvers = [...overRuns.entries()]
        .map(([over, runs]) => ({ over, runs }))
        .sort((a, b) => b.runs - a.runs)
        .slice(0, 3);

    const finalScore = {
        runs: inningsRecord.runs,
        wickets: inningsRecord.wickets,
        overs: formatOvers(inningsRecord.legalBalls),
        legalBalls: inningsRecord.legalBalls,
    };

    return {
        innings,
        battingTeam: inningsRecord.battingTeam,
        finalScore,
        topScorers,
        highestScoringOvers,
        boundaryCount: boundaries.length,
        boundaries: boundaries.slice(0, 10),
        wicketCount: wickets.length,
        wickets: wickets.slice(0, 10),
    };
};

const makeFallbackSummary = (facts) => {
    const { finalScore } = facts;
    const topScorer = facts.topScorers[0];
    const highestOver = facts.highestScoringOvers[0];
    const firstWicket = facts.wickets[0];

    const highlights = [
        topScorer
            ? `${topScorer.name} top-scored with ${topScorer.runs} runs.`
            : "No batter has recorded a run in this innings.",

        highestOver
            ? `Over ${highestOver.over} was the highest-scoring over with ${highestOver.runs} runs.`
            : firstWicket
              ? `${firstWicket.batter} was dismissed by ${firstWicket.bowler}.`
              : "No completed over or wicket is recorded in the innings data.",

        `The innings included ${facts.boundaryCount} boundary deliveries and ${facts.wicketCount} wickets.`,
    ];

    return {
        summary: `${facts.battingTeam} finished innings ${facts.innings} on ${finalScore.runs}/${finalScore.wickets} after ${finalScore.overs} overs.`,
        highlights,
    };
};

const makePublicSummary = (summary) => ({
    matchId: summary.matchId,
    innings: summary.innings,
    battingTeam: summary.battingTeam,
    summary: summary.summary,
    highlights: summary.highlights,
    finalScore: summary.finalScore,
    source: summary.source,
    createdAt: summary.createdAt,
});

export const generateAndSaveInningsSummary = async (matchId, innings) => {
    const existing = await InningsSummary.findOne({
        matchId,
        innings,
    }).lean();

    if (existing) {
        return existing;
    }

    const facts = await buildInningsFacts(matchId, innings);

    let generatedSummary;
    let source = "fallback";

    if (process.env.GEMINI_API_KEY?.trim()) {
        try {
            const response = await generateGeminiJson({
                systemInstruction: `
You write a short cricket innings summary using only the supplied stored facts.

Do not add, calculate, or guess any score, player statistic, event, result, or prediction.
Return exactly three short highlights.
If the facts do not support a detail, leave it out.
Return JSON only in this exact format:
{"summary":"one short summary sentence","highlights":["highlight 1","highlight 2","highlight 3"]}
                `.trim(),
                userContent: JSON.stringify({ facts }),
                maxOutputTokens: 512,
                temperature: 0,
            });

            generatedSummary = parseGeneratedSummary(response, facts);
            source = "ai";
        } catch (error) {
            console.warn(
                `AI innings summary failed for ${matchId}, innings ${innings}:`,
                error.message
            );

            generatedSummary = makeFallbackSummary(facts);
        }
    } else {
        generatedSummary = makeFallbackSummary(facts);
    }

    try {
        const savedSummary = await InningsSummary.findOneAndUpdate(
            { matchId, innings },
            {
                $setOnInsert: {
                    matchId,
                    innings,
                    battingTeam: facts.battingTeam,
                    summary: generatedSummary.summary,
                    highlights: generatedSummary.highlights,
                    finalScore: facts.finalScore,
                    source,
                },
            },
            {
                new: true,
                upsert: true,
                setDefaultsOnInsert: true,
            }
        );

        return savedSummary;
    } catch (error) {
        if (error.code === 11000) {
            return InningsSummary.findOne({ matchId, innings });
        }

        throw error;
    }
};

export const getMatchInningsSummaries = async (matchId, innings) => {
    const matchExists = await Match.exists({ matchId });

    if (!matchExists) {
        throw new ApiError(404, "Match not found");
    }

    const filter = { matchId };

    if (innings !== undefined) {
        filter.innings = innings;
    }

    const summaries = await InningsSummary.find(filter)
        .sort({ innings: 1 })
        .lean();

    return summaries.map(makePublicSummary);
};