import { randomUUID } from "node:crypto";

import {
    DEMO_MATCH_ID,
    SIMULATOR_INTERVAL_MS,
} from "../constants.js";

import {
    acquireRedisLease,
    isRedisReady,
    releaseRedisLease,
    renewRedisLease,
} from "../db/redis.js";

import {
    ensureDemoMatch,
    simulateNextBall,
} from "./matchEngine.js";

const LEASE_KEY = `krikbuzz:lease:simulator:${DEMO_MATCH_ID}:v1`;
const LEASE_TTL_MS = 30_000;
const LEASE_RENEW_INTERVAL_MS = 10_000;
const LEASE_SAFETY_MARGIN_MS = 2_000;
const ELECTION_RETRY_INTERVAL_MS = 3_000;

let simulatorIsRunning = false;
let simulatorIsLeader = false;
let distributedLeaseEnabled = false;

let leaseToken = null;
let leaseExpiresAt = 0;

let simulatorTimer = null;
let electionTimer = null;
let leaseRenewTimer = null;

let activeSimulationPromise = null;
let leadershipAttemptPromise = null;
let leaseRenewPromise = null;

const hasRedisConfiguration = () =>
    Boolean(process.env.REDIS_URL?.trim());

const clearSimulatorTimer = () => {
    if (simulatorTimer) {
        clearTimeout(simulatorTimer);
        simulatorTimer = null;
    }
};

const canGenerateBall = () => {
    if (!simulatorIsRunning) return false;

    // Without Redis, only single-instance mode is supported.
    if (!distributedLeaseEnabled) return true;

    return (
        simulatorIsLeader &&
        Boolean(leaseToken) &&
        isRedisReady() &&
        Date.now() + LEASE_SAFETY_MARGIN_MS < leaseExpiresAt
    );
};

const scheduleNextBall = () => {
    if (!canGenerateBall() || simulatorTimer) return;

    simulatorTimer = setTimeout(() => {
        simulatorTimer = null;
        void createNextBall();
    }, SIMULATOR_INTERVAL_MS);

    simulatorTimer.unref();
};

const createNextBall = async () => {
    if (!canGenerateBall() || activeSimulationPromise) return;

    const task = (async () => {
        try {
            await simulateNextBall(DEMO_MATCH_ID);
        } catch (error) {
            console.error("Demo match simulator error:", error.message);
        }
    })();

    activeSimulationPromise = task;

    try {
        await task;
    } finally {
        if (activeSimulationPromise === task) {
            activeSimulationPromise = null;
        }

        scheduleNextBall();
    }
};

const scheduleElectionRetry = () => {
    if (
        !simulatorIsRunning ||
        !distributedLeaseEnabled ||
        simulatorIsLeader ||
        electionTimer
    ) {
        return;
    }

    const jitter = Math.floor(Math.random() * 1_000);

    electionTimer = setTimeout(() => {
        electionTimer = null;
        void attemptLeadership();
    }, ELECTION_RETRY_INTERVAL_MS + jitter);

    electionTimer.unref();
};

const relinquishLeadership = (reason) => {
    simulatorIsLeader = false;
    leaseToken = null;
    leaseExpiresAt = 0;

    if (leaseRenewTimer) {
        clearTimeout(leaseRenewTimer);
        leaseRenewTimer = null;
    }

    clearSimulatorTimer();

    console.warn(
        `[simulator] ${reason}; this instance stopped generating balls.`
    );

    scheduleElectionRetry();
};

const scheduleLeaseRenewal = () => {
    if (!simulatorIsLeader || !leaseToken) return;

    if (leaseRenewTimer) {
        clearTimeout(leaseRenewTimer);
    }

    leaseRenewTimer = setTimeout(() => {
        leaseRenewTimer = null;
        void renewSimulatorLease();
    }, LEASE_RENEW_INTERVAL_MS);

    leaseRenewTimer.unref();
};

const renewSimulatorLease = () => {
    if (leaseRenewPromise) return leaseRenewPromise;

    if (!simulatorIsLeader || !leaseToken) {
        return Promise.resolve(false);
    }

    const currentToken = leaseToken;

    leaseRenewPromise = (async () => {
        try {
            if (!isRedisReady()) {
                throw new Error("Redis connection is not ready.");
            }

            const renewed = await renewRedisLease(
                LEASE_KEY,
                currentToken,
                LEASE_TTL_MS
            );

            if (!renewed) {
                relinquishLeadership("Redis simulator lease was lost");
                return false;
            }

            if (
                leaseToken !== currentToken ||
                !simulatorIsLeader
            ) {
                return false;
            }

            leaseExpiresAt = Date.now() + LEASE_TTL_MS;
            scheduleLeaseRenewal();
            scheduleNextBall();

            return true;
        } catch (error) {
            console.error(
                "[simulator] Could not confirm Redis lease renewal:",
                error.message
            );

            relinquishLeadership("Redis lease could not be confirmed");
            return false;
        }
    })().finally(() => {
        leaseRenewPromise = null;
    });

    return leaseRenewPromise;
};

const attemptLeadership = () => {
    if (leadershipAttemptPromise) return leadershipAttemptPromise;

    if (
        !simulatorIsRunning ||
        !distributedLeaseEnabled ||
        simulatorIsLeader
    ) {
        return Promise.resolve(false);
    }

    const attempt = (async () => {
        try {
            if (!isRedisReady()) return false;

            const token = randomUUID();
            const acquired = await acquireRedisLease(
                LEASE_KEY,
                token,
                LEASE_TTL_MS
            );

            if (!acquired) return false;

            if (!simulatorIsRunning) {
                await releaseRedisLease(LEASE_KEY, token);
                return false;
            }

            simulatorIsLeader = true;
            leaseToken = token;
            leaseExpiresAt = Date.now() + LEASE_TTL_MS;

            console.log(
                "[simulator] Redis lease acquired; this instance is the demo-match leader."
            );

            scheduleLeaseRenewal();
            void createNextBall();

            return true;
        } catch (error) {
            console.error(
                "[simulator] Could not acquire Redis lease:",
                error.message
            );

            return false;
        }
    })();

    leadershipAttemptPromise = attempt.finally(() => {
        leadershipAttemptPromise = null;
        scheduleElectionRetry();
    });

    return leadershipAttemptPromise;
};

export const startMatchSimulator = async () => {
    if (simulatorIsRunning) return;

    await ensureDemoMatch();

    simulatorIsRunning = true;
    distributedLeaseEnabled = hasRedisConfiguration();

    if (!distributedLeaseEnabled) {
        console.warn(
            "[simulator] REDIS_URL is not set; running in single-instance mode."
        );

        void createNextBall();
        return;
    }

    console.log("[simulator] Waiting for the Redis demo-match leader lease.");
    void attemptLeadership();
};

export const stopMatchSimulator = async () => {
    simulatorIsRunning = false;

    clearSimulatorTimer();

    if (electionTimer) {
        clearTimeout(electionTimer);
        electionTimer = null;
    }

    // Wait for an in-progress lease acquisition to finish.
    if (leadershipAttemptPromise) {
        await leadershipAttemptPromise;
    }

    // Let an active ball finish while its lease can still be renewed.
    if (activeSimulationPromise) {
        await activeSimulationPromise;
    }

    if (leaseRenewTimer) {
        clearTimeout(leaseRenewTimer);
        leaseRenewTimer = null;
    }

    // A renewal might already be in flight.
    if (leaseRenewPromise) {
        await leaseRenewPromise;
    }

    if (leaseRenewTimer) {
        clearTimeout(leaseRenewTimer);
        leaseRenewTimer = null;
    }

    const token = leaseToken;

    simulatorIsLeader = false;
    leaseToken = null;
    leaseExpiresAt = 0;

    if (token) {
        try {
            const released = await releaseRedisLease(LEASE_KEY, token);

            if (released) {
                console.log("[simulator] Redis leader lease released.");
            }
        } catch (error) {
            // If Redis is unreachable, the lease expires automatically.
            console.warn(
                "[simulator] Could not release Redis lease:",
                error.message
            );
        }
    }
};