import { broadcastBall } from "../sockets/broadcast.js";
import { withMatchLock } from "../utils/matchQueue.js";
import { scoreOverPredictions } from "../services/prediction.service.js";
import { generateBallCommentary } from "../services/commentary.service.js";
import { generateAndSaveInningsSummary } from "../services/summary.service.js";
import { sendWicketNotifications } from "../services/notification.service.js";

import Match from "../models/match.model.js";
import Ball from "../models/ball.model.js";

import { ApiError } from "../utils/ApiError.js";
import {
    DEMO_MATCH_ID,
    DEMO_MAX_OVERS,
    EXTRA_TYPES,
    MATCH_STATUS,
} from "../constants.js";

import { DEMO_TEAMS } from "./teams.js";
import { generateBallOutcome } from "./ballGenerator.js";

export const ensureDemoMatch = async () => {
    try {
        const match = await Match.findOneAndUpdate(
            { matchId: DEMO_MATCH_ID },
            {
                $setOnInsert: {
                    matchId: DEMO_MATCH_ID,
                    title: "India vs Australia - Demo",
                    teams: DEMO_TEAMS,
                    status: MATCH_STATUS.LIVE,
                    currentInnings: 1,
                    maxOvers: DEMO_MAX_OVERS,
                    score: {
                        runs: 0,
                        wickets: 0,
                        legalBalls: 0,
                    },
                    nextSeq: 1,
                    inningsHistory: [],
                    strikerIndex: 0,
                    nonStrikerIndex: 1,
                    nextBatterIndex: 2,
                },
            },
            {
                new: true,
                upsert: true,
                setDefaultsOnInsert: true,
            }
        );

        return match;
    } catch (error) {
        // If another startup created "demo" at the same time, fetch it.
        if (error.code === 11000) {
            return Match.findOne({ matchId: DEMO_MATCH_ID });
        }

        throw error;
    }
};

const swapStrike = (match) => {
    const previousStriker = match.strikerIndex;

    match.strikerIndex = match.nonStrikerIndex;
    match.nonStrikerIndex = previousStriker;
};

const makeCommentary = ({
    batter,
    batterRuns,
    totalRuns,
    extraType,
    isWicket,
    wicketType,
}) => {
    if (isWicket) {
        return `${batter} is out, ${wicketType}.`;
    }

    if (extraType === EXTRA_TYPES.WIDE) {
        return "Wide ball. One extra run added.";
    }

    if (extraType === EXTRA_TYPES.NO_BALL) {
        return `No-ball. ${totalRuns} run${totalRuns === 1 ? "" : "s"} added.`;
    }

    if (batterRuns === 6) {
        return `${batter} hits a six.`;
    }

    if (batterRuns === 4) {
        return `${batter} hits a four.`;
    }

    if (totalRuns === 0) {
        return `${batter} scores no runs.`;
    }

    return `${batter} scores ${totalRuns} run${totalRuns === 1 ? "" : "s"}.`;
};

export const simulateNextBall = async (matchId) => {
    return withMatchLock(matchId, async () => {
        const match = await Match.findOne({ matchId });

        if (!match) {
            throw new ApiError(404, "Match not found");
        }

        if (match.status !== MATCH_STATUS.LIVE) {
            throw new ApiError(409, "This match is not live");
        }

        // Recover the sequence if a previous process stopped between writes.
        const lastBall = await Ball.findOne({ matchId })
            .sort({ seq: -1 })
            .select("seq")
            .lean();

        if (lastBall && match.nextSeq <= lastBall.seq) {
            match.nextSeq = lastBall.seq + 1;
        }

        let battingIndex = (match.currentInnings - 1) % match.teams.length;
        let battingTeam = match.teams[battingIndex];

        const maxWickets = Math.max(1, battingTeam.players.length - 1);
        const inningsIsOver =
            match.score.legalBalls >= match.maxOvers * 6 ||
            match.score.wickets >= maxWickets;

        let completedInningsNumber = null;

        // The demo match starts another innings so it can keep running forever.
        if (inningsIsOver) {
            completedInningsNumber = match.currentInnings;

            match.inningsHistory.push({
                innings: match.currentInnings,
                battingTeam: battingTeam.name,
                runs: match.score.runs,
                wickets: match.score.wickets,
                legalBalls: match.score.legalBalls,
            });

            match.currentInnings += 1;
            match.score = {
                runs: 0,
                wickets: 0,
                legalBalls: 0,
            };
            match.strikerIndex = 0;
            match.nonStrikerIndex = 1;
            match.nextBatterIndex = 2;

            battingIndex = (match.currentInnings - 1) % match.teams.length;
            battingTeam = match.teams[battingIndex];
        }

        const bowlingIndex = (battingIndex + 1) % match.teams.length;
        const bowlingTeam = match.teams[bowlingIndex];

        const batter =
            battingTeam.players[match.strikerIndex] || battingTeam.players[0];

        const bowlerIndex =
            Math.floor(match.score.legalBalls / 6) %
            bowlingTeam.players.length;

        const bowler = bowlingTeam.players[bowlerIndex];

        const outcome = generateBallOutcome();
        const totalRuns = outcome.batterRuns + outcome.extraRuns;
        const seq = match.nextSeq;

        const ball = await Ball.create({
            matchId,
            seq,
            innings: match.currentInnings,
            over: Math.floor(match.score.legalBalls / 6) + 1,
            ballInOver: (match.score.legalBalls % 6) + 1,
            battingTeam: battingTeam.name,
            bowlingTeam: bowlingTeam.name,
            batter,
            bowler,
            batterRuns: outcome.batterRuns,
            extraRuns: outcome.extraRuns,
            extraType: outcome.extraType,
            totalRuns,
            isLegal: outcome.isLegal,
            isWicket: outcome.isWicket,
            wicketType: outcome.wicketType,
            commentary: makeCommentary({
                batter,
                batterRuns: outcome.batterRuns,
                totalRuns,
                extraType: outcome.extraType,
                isWicket: outcome.isWicket,
                wicketType: outcome.wicketType,
            }),
            commentaryStatus: "pending",
        });

        match.nextSeq = seq + 1;
        match.score.runs += totalRuns;

        if (outcome.isWicket) {
            match.score.wickets += 1;

            if (match.nextBatterIndex < battingTeam.players.length) {
                match.strikerIndex = match.nextBatterIndex;
                match.nextBatterIndex += 1;
            }
        } else {
            const completedRuns =
                outcome.batterRuns +
                ([EXTRA_TYPES.BYE, EXTRA_TYPES.LEG_BYE].includes(
                    outcome.extraType
                )
                    ? outcome.extraRuns
                    : 0);

            if (completedRuns % 2 === 1) {
                swapStrike(match);
            }
        }

        if (outcome.isLegal) {
            match.score.legalBalls += 1;

            if (match.score.legalBalls % 6 === 0) {
                swapStrike(match);
            }
        }

        const currentMaxWickets = Math.max(1, battingTeam.players.length - 1);

        const overFinished =
            outcome.isLegal &&
            match.score.legalBalls > 0 &&
            match.score.legalBalls % 6 === 0;

        const inningsFinished =
            match.score.legalBalls >= match.maxOvers * 6 ||
            match.score.wickets >= currentMaxWickets;

        await match.save();

        // Broadcast the live ball first, then score predictions for that over.
        broadcastBall(ball);

        if (outcome.isWicket) {
            void sendWicketNotifications(ball, match).catch((error) => {
                console.error(
                    "Could not send wicket notification:",
                    error.message
                );
            });
        }

        // Ball pehle hi save aur broadcast ho chuki hai.
        // AI background mein chalega; live feed iska wait nahi karegi.
        void generateBallCommentary(ball.toObject()).catch((error) => {
            console.error("Could not generate ball commentary:", error.message);
        });

        if (completedInningsNumber !== null) {
            void generateAndSaveInningsSummary(
                matchId,
                completedInningsNumber
            ).catch((error) => {
                console.error("Could not generate innings summary:", error.message);
            });
        }

        if (overFinished || inningsFinished) {
            try {
                await scoreOverPredictions(matchId, ball.innings, ball.over);
            } catch (error) {
                console.error("Could not score over predictions:", error.message);
            }
        }

        return ball;
    });
};