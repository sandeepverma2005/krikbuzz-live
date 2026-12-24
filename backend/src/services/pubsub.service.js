import { randomUUID } from "node:crypto";

import {
    isRedisReady,
    publishRedisMessage,
    subscribeRedisChannel,
} from "../db/redis.js";

const MATCH_EVENTS_CHANNEL = "krikbuzz:match-events:v1";
const ALLOWED_EVENT_TYPES = new Set(["ball", "chat", "commentary"]);
const MAX_EVENT_BYTES = 128 * 1024;
const MAX_SEEN_EVENTS = 5000;
const SEEN_EVENT_TTL_MS = 60_000;

const instanceId = randomUUID();
const seenEventIds = new Map();

let remoteEventHandler = null;
let subscriptionPromise = null;
let isSubscribed = false;
let publishQueue = Promise.resolve();

const isObject = (value) =>
    typeof value === "object" && value !== null && !Array.isArray(value);

const isValidEvent = (event) =>
    isObject(event) &&
    event.version === 1 &&
    typeof event.eventId === "string" &&
    typeof event.originId === "string" &&
    ALLOWED_EVENT_TYPES.has(event.type) &&
    typeof event.matchId === "string" &&
    event.matchId.length > 0 &&
    event.matchId.length <= 100 &&
    isObject(event.payload);

const rememberEvent = (eventId) => {
    const now = Date.now();

    for (const [id, expiresAt] of seenEventIds) {
        if (expiresAt > now) break;
        seenEventIds.delete(id);
    }

    seenEventIds.set(eventId, now + SEEN_EVENT_TTL_MS);

    while (seenEventIds.size > MAX_SEEN_EVENTS) {
        const oldestId = seenEventIds.keys().next().value;
        if (!oldestId) break;
        seenEventIds.delete(oldestId);
    }
};

const receiveRedisMessage = async (rawMessage, receivedChannel) => {
    if (receivedChannel !== MATCH_EVENTS_CHANNEL) return;

    if (
        typeof rawMessage !== "string" ||
        Buffer.byteLength(rawMessage, "utf8") > MAX_EVENT_BYTES
    ) {
        console.warn("[pubsub] Ignored an invalid or oversized message.");
        return;
    }

    let event;

    try {
        event = JSON.parse(rawMessage);
    } catch {
        console.warn("[pubsub] Ignored a message with invalid JSON.");
        return;
    }

    if (!isValidEvent(event)) {
        console.warn("[pubsub] Ignored a message with an invalid event shape.");
        return;
    }

    // The publisher already delivered this event to its own local clients.
    if (event.originId === instanceId) return;

    if (seenEventIds.has(event.eventId)) return;
    rememberEvent(event.eventId);

    try {
        await remoteEventHandler?.(event);
    } catch (error) {
        console.error("[pubsub] Remote event handler failed:", error.message);
    }
};

export const initializeMatchPubSub = async (onRemoteEvent) => {
    if (typeof onRemoteEvent !== "function") {
        throw new TypeError("A remote event handler is required.");
    }

    remoteEventHandler = onRemoteEvent;

    if (isSubscribed) return true;

    if (!isRedisReady()) {
        console.warn(
            "[pubsub] Redis is not ready; cross-instance fan-out is disabled."
        );
        return false;
    }

    if (subscriptionPromise) {
        return subscriptionPromise;
    }

    subscriptionPromise = (async () => {
        await subscribeRedisChannel(
            MATCH_EVENTS_CHANNEL,
            receiveRedisMessage
        );

        isSubscribed = true;
        console.log(
            `[pubsub] Subscribed to ${MATCH_EVENTS_CHANNEL} (${instanceId}).`
        );

        return true;
    })();

    try {
        return await subscriptionPromise;
    } finally {
        subscriptionPromise = null;
    }
};

export const publishMatchEvent = async ({ type, matchId, payload }) => {
    if (
        !ALLOWED_EVENT_TYPES.has(type) ||
        !matchId ||
        !isObject(payload) ||
        !isRedisReady()
    ) {
        return false;
    }

    const event = {
        version: 1,
        eventId: randomUUID(),
        originId: instanceId,
        type,
        matchId: String(matchId),
        payload,
    };

    const serializedEvent = JSON.stringify(event);

    // Keep events published by this instance in order.
    const publishTask = publishQueue.then(async () => {
        if (!isRedisReady()) return false;

        return publishRedisMessage(
            MATCH_EVENTS_CHANNEL,
            serializedEvent
        );
    });

    // One failed publish must not block all later events.
    publishQueue = publishTask.catch(() => false);

    return publishTask;
};