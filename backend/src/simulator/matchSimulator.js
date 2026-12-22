import {
    DEMO_MATCH_ID,
    SIMULATOR_INTERVAL_MS,
} from "../constants.js";

import {
    ensureDemoMatch,
    simulateNextBall,
} from "./matchEngine.js";

let simulatorIsRunning = false;
let simulatorTimer = null;

const createNextBall = async () => {
    if (!simulatorIsRunning) return;

    try {
        await simulateNextBall(DEMO_MATCH_ID);
    } catch (error) {
        console.error("Demo match simulator error:", error.message);
    }

    if (simulatorIsRunning) {
        simulatorTimer = setTimeout(createNextBall, SIMULATOR_INTERVAL_MS);
    }
};

export const startMatchSimulator = async () => {
    if (simulatorIsRunning) return;

    await ensureDemoMatch();

    simulatorIsRunning = true;

    console.log("Demo match is live. Simulator is running.");
    void createNextBall();
};

export const stopMatchSimulator = () => {
    simulatorIsRunning = false;

    if (simulatorTimer) {
        clearTimeout(simulatorTimer);
        simulatorTimer = null;
    }
};