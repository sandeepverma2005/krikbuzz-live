import Match from "../models/match.model.js";
import Ball from "../models/ball.model.js";

import { ApiError } from "../utils/ApiError.js";
import { makeScorecard, formatOvers } from "./scorecard.service.js";
import { getPredictionWindow } from "./prediction.service.js";

const makePublicTeam = (team) => ({
    name: team.name,
    shortName: team.shortName,
});

const makePublicMatch = async (match) => {
    const battingIndex = (match.currentInnings - 1) % match.teams.length;
    const bowlingIndex = (battingIndex + 1) % match.teams.length;

    return {
        id: match.matchId,
        title: match.title,
        status: match.status,
        innings: match.currentInnings,
        maxOvers: Number(match.maxOvers) || 20,
        maxWickets: Math.max(
            1,
            (match.teams[battingIndex]?.players?.length || 11) - 1
        ),
        teams: match.teams.map(makePublicTeam),
        battingTeam: makePublicTeam(match.teams[battingIndex]),
        bowlingTeam: makePublicTeam(match.teams[bowlingIndex]),
        score: makeScorecard(match.score),
        lastSeq: Math.max(0, (match.nextSeq || 1) - 1),
        predictionWindow: await getPredictionWindow(match),
        previousInnings: match.inningsHistory.map((innings) => ({
            innings: innings.innings,
            battingTeam: innings.battingTeam,
            runs: innings.runs,
            wickets: innings.wickets,
            overs: formatOvers(innings.legalBalls),
        })),
    };
};

export const toPublicBall = (ball) => ({
    seq: ball.seq,
    innings: ball.innings,
    over: ball.over,
    ballInOver: ball.ballInOver,
    battingTeam: ball.battingTeam,
    bowlingTeam: ball.bowlingTeam,
    batter: ball.batter,
    bowler: ball.bowler,
    batterRuns: ball.batterRuns,
    extraRuns: ball.extraRuns,
    extraType: ball.extraType,
    totalRuns: ball.totalRuns,
    isLegal: ball.isLegal,
    isWicket: ball.isWicket,
    wicketType: ball.wicketType,
    commentary: ball.commentary,
    commentaryStatus: ball.commentaryStatus || "pending",
    createdAt: ball.createdAt,
});

export const getMatches = async () => {
    const matches = await Match.find({})
        .sort({ updatedAt: -1 })
        .lean();

    return Promise.all(matches.map(makePublicMatch));
};

export const getBallsAfter = async (matchId, since) => {
    const matchExists = await Match.exists({ matchId });

    if (!matchExists) {
        throw new ApiError(404, "Match not found");
    }

    const balls = await Ball.find({
        matchId,
        seq: { $gt: since },
    })
        .sort({ seq: 1 })
        .lean();

    return balls.map(toPublicBall);
};