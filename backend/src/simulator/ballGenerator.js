import { EXTRA_TYPES } from "../constants.js";

const getRandomItem = (items) => {
    const index = Math.floor(Math.random() * items.length);
    return items[index];
};

const makeLegalBall = () => {
    const roll = Math.random();

    if (roll < 0.28) {
        return { batterRuns: 0 };
    }

    if (roll < 0.62) {
        return { batterRuns: 1 };
    }

    if (roll < 0.75) {
        return { batterRuns: 2 };
    }

    if (roll < 0.77) {
        return { batterRuns: 3 };
    }

    if (roll < 0.89) {
        return { batterRuns: 4 };
    }

    if (roll < 0.95) {
        return { batterRuns: 6 };
    }

    return {
        batterRuns: 0,
        isWicket: true,
        wicketType: getRandomItem(["bowled", "caught", "lbw"]),
    };
};

export const generateBallOutcome = () => {
    const extraRoll = Math.random();

    if (extraRoll < 0.04) {
        return {
            batterRuns: 0,
            extraRuns: 1,
            extraType: EXTRA_TYPES.WIDE,
            isLegal: false,
            isWicket: false,
            wicketType: null,
        };
    }

    if (extraRoll < 0.06) {
        return {
            batterRuns: getRandomItem([0, 1, 2, 4, 6]),
            extraRuns: 1,
            extraType: EXTRA_TYPES.NO_BALL,
            isLegal: false,
            isWicket: false,
            wicketType: null,
        };
    }

    const outcome = makeLegalBall();

    return {
        batterRuns: outcome.batterRuns,
        extraRuns: 0,
        extraType: null,
        isLegal: true,
        isWicket: Boolean(outcome.isWicket),
        wicketType: outcome.wicketType || null,
    };
};