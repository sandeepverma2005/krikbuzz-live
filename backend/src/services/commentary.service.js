import Ball from "../models/ball.model.js";
import { generateGeminiJson } from "../config/gemini.js";
import { broadcastCommentary } from "../sockets/broadcast.js";

const MAX_ACTIVE_JOBS = 2;
const MAX_QUEUED_JOBS = 100;

let activeJobs = 0;
const pendingJobs = [];

const drainQueue = () => {
    while (activeJobs < MAX_ACTIVE_JOBS && pendingJobs.length > 0) {
        const job = pendingJobs.shift();
        activeJobs += 1;

        Promise.resolve()
            .then(job.task)
            .then(job.resolve, job.reject)
            .finally(() => {
                activeJobs -= 1;
                drainQueue();
            });
    }
};

const enqueueCommentaryJob = (task) => {
    if (pendingJobs.length >= MAX_QUEUED_JOBS) {
        return Promise.resolve(false);
    }

    return new Promise((resolve, reject) => {
        pendingJobs.push({ task, resolve, reject });
        drainQueue();
    });
};

const makeBallFacts = (ball) => ({
    innings: Number(ball.innings),
    over: Number(ball.over),
    ballInOver: Number(ball.ballInOver),
    battingTeam: String(ball.battingTeam),
    bowlingTeam: String(ball.bowlingTeam),
    batter: String(ball.batter),
    bowler: String(ball.bowler),
    batterRuns: Number(ball.batterRuns),
    extraRuns: Number(ball.extraRuns),
    extraType: ball.extraType || null,
    totalRuns: Number(ball.totalRuns),
    isLegal: Boolean(ball.isLegal),
    isWicket: Boolean(ball.isWicket),
    wicketType: ball.wicketType || null,
});

export const parseCommentaryResponse = (text, facts) => {
    let result;

    try {
        result = JSON.parse(text);
    } catch {
        throw new Error("Gemini returned invalid commentary JSON");
    }

    if (typeof result?.commentary !== "string") {
        throw new Error("Gemini commentary is missing");
    }

    const commentary = result.commentary.replace(/\s+/g, " ").trim();

    if (!commentary || commentary.length > 160) {
        throw new Error("Gemini commentary must be one short line");
    }

    // Don't accept numeric claims that weren't present in the ball data.
    const allowedNumbers = new Set(
        [
            facts.innings,
            facts.over,
            facts.ballInOver,
            facts.batterRuns,
            facts.extraRuns,
            facts.totalRuns,
        ].map(String)
    );

    const numbersInCommentary =
        commentary.match(/\b\d+(?:\.\d+)?\b/g) || [];

    if (numbersInCommentary.some((number) => !allowedNumbers.has(number))) {
        throw new Error("Commentary contains a number not in the ball data");
    }

    return commentary;
};

const getFallbackCommentary = (ball) => {
    const existingCommentary = ball.commentary?.replace(/\s+/g, " ").trim();

    if (existingCommentary) {
        return existingCommentary;
    }

    return `${ball.batter} scores ${ball.totalRuns} runs.`;
};

const saveCommentary = async (ball, commentary, source) => {
    const result = await Ball.updateOne(
        {
            matchId: ball.matchId,
            seq: ball.seq,
            commentaryStatus: "pending",
        },
        {
            $set: {
                commentary,
                commentaryStatus: source,
            },
        }
    );

    // If it was already processed, don't broadcast a duplicate update.
    if (result.matchedCount === 0) {
        return;
    }

    broadcastCommentary(ball.matchId, {
        seq: ball.seq,
        commentary,
        source,
    });
};

const generateAndSaveCommentary = async (ball, facts) => {
    const fallback = getFallbackCommentary(ball);

    try {
        if (!process.env.GEMINI_API_KEY?.trim()) {
            await saveCommentary(ball, fallback, "fallback");
            return;
        }

        const response = await generateGeminiJson({
            systemInstruction: `
You are a live cricket commentator.

Write exactly one short sentence using only the delivery facts provided.
Do not invent match context, player history, score, predictions, or events.
Use only the supplied player and team names.
Return JSON only in this exact format:
{"commentary":"one short sentence"}
            `.trim(),
            userContent: JSON.stringify({ delivery: facts }),
            maxOutputTokens: 80,
            temperature: 0,
        });

        const commentary = parseCommentaryResponse(response, facts);

        await saveCommentary(ball, commentary, "ai");
    } catch (error) {
        console.warn(
            `AI commentary failed for ${ball.matchId} seq ${ball.seq}:`,
            error.message
        );

        await saveCommentary(ball, fallback, "fallback");
    }
};

export const generateBallCommentary = async (ball) => {
    const facts = makeBallFacts(ball);

    const accepted = await enqueueCommentaryJob(() =>
        generateAndSaveCommentary(ball, facts)
    );

    // If the queue is full, preserve a commentary line without delaying live play.
    if (!accepted) {
        await saveCommentary(ball, getFallbackCommentary(ball), "fallback");
    }
};