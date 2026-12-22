export const formatOvers = (legalBalls = 0) => {
    const balls = Math.max(0, Number(legalBalls) || 0);
    const completeOvers = Math.floor(balls / 6);
    const ballsInCurrentOver = balls % 6;

    return `${completeOvers}.${ballsInCurrentOver}`;
};

export const makeScorecard = (score = {}) => {
    const runs = Number(score.runs) || 0;
    const wickets = Number(score.wickets) || 0;
    const legalBalls = Number(score.legalBalls) || 0;

    const runRate =
        legalBalls === 0
            ? 0
            : Number(((runs * 6) / legalBalls).toFixed(2));

    return {
        runs,
        wickets,
        overs: formatOvers(legalBalls),
        legalBalls,
        runRate,
    };
};