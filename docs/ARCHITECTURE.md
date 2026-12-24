# Krikbuzz Live — Architecture

## Overview
Krikbuzz Live is a JavaScript ES-module application:
- `frontend/`: React, Vite and Tailwind CSS; mobile-first match centre.
- `backend/`: Express REST API, Mongoose models, `ws` WebSocket hub and demo simulator.
- MongoDB: persistent matches, balls, predictions, chats, users, subscriptions and summary data.
- Redis Pub/Sub: realtime event fan-out between backend instances.
- Gemini: optional AI commentary; rate-limit or generation failures use fallback commentary.
- Browser APIs: Web Push, Service Worker, Web Speech recognition and speech synthesis.

## Server startup
`backend/src/index.js` starts the HTTP server and, in order:
1. Connects to MongoDB.
2. Connects to Redis when `REDIS_URL` is configured.
3. Subscribes to the match-events Pub/Sub channel.
4. Initializes the WebSocket hub.
5. Starts the demo match simulator.
6. Begins listening for HTTP and WebSocket traffic.

Without `REDIS_URL`, the app can run in single-instance mode. If `REDIS_URL` is configured but Redis cannot be reached during startup, startup fails instead of silently claiming cross-instance support.

## Match simulation and persistence
`matchEngine.js` generates a delivery while holding a process-local `withMatchLock` for that match. It persists a `Ball`, updates the `Match` score and next sequence, then broadcasts the saved ball. Score and run rate use legal-ball count; wides and no-balls do not increase legal balls. Ball sequence replay is backed by MongoDB, not Redis. AI commentary is generated asynchronously, validated against the saved delivery facts and persisted before a commentary update is broadcast. When AI generation fails or is rate-limited, the simulator keeps a fallback line. Wicket push is best-effort and runs after the wicket ball and updated match score have been saved. Push delivery failure must not stop match simulation.

## WebSocket replay and ordering
Each backend process has its own local WebSocket clients, grouped by match. For a new connection:
1. Validate `/ws`, `matchId` and `since`.
2. Add the client to the process-local match group with replay mode enabled.
3. Query MongoDB for balls with `seq > since`, sorted ascending.
4. Queue replay balls while any concurrent live balls are also buffered.
5. Send contiguous sequence numbers in order and then continue live updates.

A slow client whose buffered data exceeds the configured limit is closed with WebSocket status `1013`; it can reconnect and replay persisted balls.

## Redis Pub/Sub fan-out
`broadcast.js` first broadcasts to clients connected to its own process, then publishes ball, chat or commentary events to Redis. Each backend instance subscribes to the shared match-events channel and forwards remote events only to its local WebSocket clients. A received remote event is not republished, preventing a Redis echo loop. Redis Pub/Sub provides delivery to currently connected subscribers; it is not a persistent event log. MongoDB remains the ball replay source. Chat history is loaded from MongoDB after reconnect.

## Simulator leader lease
With Redis configured, the automatic demo simulator uses a token-owned Redis lease:
- The lease is acquired by one instance.
- The leader renews it periodically.
- Renew/release operations check the owner token.
- If leadership cannot be confirmed, that instance stops generating automatic demo balls and retries election.
- Graceful shutdown releases the lease; after a process crash, the lease expires and a standby instance can take over.

This lease coordinates the automatic demo simulator. It is not a distributed lock for every possible admin-triggered simulation request.

## Authentication and moderation
Public signup creates fans; admin privileges are not accepted from public signup input. Protected HTTP routes verify a JWT. The simulator HTTP route also requires the admin role. Chat is moderated before persistence or broadcast, and the chat API has a per-user rate limit. Fan chat is sent through authenticated HTTP and broadcast to WebSocket clients.

## AI
- Ball commentary uses supplied delivery facts and is checked for unsupported numeric claims.
- Ask the Match uses stored match data for factual answers and refuses unsupported questions rather than inventing match statistics.
- Innings summaries are generated and persisted after innings completion.

## Push notifications
The browser creates a PushSubscription after permission is granted. Authenticated subscription endpoints associate the browser endpoint and keys with a user. A persisted wicket triggers an asynchronous push attempt. Expired provider endpoints are removed. `matchId` omitted from subscription means all-match wicket notifications. A match-specific notification subscription uses the MongoDB match `_id`, not a public route alias such as `demo`.

## PWA and offline data
The service worker handles both push notifications and app-shell caching. It caches the built application shell and static assets, not backend API responses. The frontend stores a last-known public scorecard and a limited ball history locally. Offline users can read that snapshot; predictions, chat and fresh AI answers still need connectivity.

## Voice Q&A
Voice input uses the browser's Speech Recognition API when available. The transcript can be reviewed or edited before submission to the same grounded Ask the Match API used by typed questions. Speech synthesis can read the answer aloud. Browser support and microphone permissions vary.