# Krikbuzz Live Architecture

This file explains how Krikbuzz Live is put together, what gets saved in MongoDB, and why I picked certain approaches over others.

## Architecture Diagram

```mermaid
flowchart LR
  Browser["React PWA + Service Worker"] -->|HTTP REST| API["Express API + Simulator"]
  Browser -->|WebSocket /ws?matchId&since| WS["ws Hub"]
  API --> Mongo["MongoDB"]
  API --> Gemini["Gemini AI (Optional)"]
  API --> WebPush["Web Push (VAPID)"]
  API --> Redis["Redis Pub/Sub + Leader Lease"]
  Redis --> WS
  WebPush -.->|Push Notification| Browser
  WS -->|Live Ball, Commentary & Chat| Browser

  subgraph Backend Instance
    API
    WS
  end
```

## Main Pieces

- frontend/: React, Vite, and Tailwind CSS mobile-first app.
- backend/: Express REST API, Mongoose models, ws WebSocket hub, and the demo match simulator.
- MongoDB: main database and source of truth for matches, balls, users, predictions, chat, innings summaries, and push subscriptions.
- Redis Pub/Sub: forwards live events between backend instances and runs the simulator leader lease when REDIS_URL is set.
- Gemini: optional layer for ball commentary, innings summaries, and chat moderation. Fallback text keeps the live score moving if Gemini fails or hits free-tier limits.
- Browser APIs: Web Push, Service Worker app-shell caching, and Speech Recognition / Synthesis for voice Q&A.

## Server Startup

When backend/src/index.js starts up, it runs these steps in order:

1. Connect to MongoDB.
2. Connect to Redis if REDIS_URL is set.
3. Subscribe to the match-events Redis Pub/Sub channel.
4. Set up the WebSocket hub.
5. Start the demo match simulator.
6. Listen for HTTP and WebSocket connections.

If REDIS_URL is left empty, the backend runs fine in single-instance mode. If REDIS_URL is set but Redis cannot be reached, startup fails right away instead of pretending cross-instance sync is working.

## Live Ball Flow and Replay

matchEngine.js creates one delivery at a time under a local withMatchLock. It saves the Ball document, updates the Match score and nextSeq, and then broadcasts the saved ball. Wides and no-balls do not increase legalBalls, so overs and run rate stay accurate.

AI commentary runs in the background after the ball is saved. It checks generated text against the actual delivery facts and broadcasts an update once saved. If Gemini is slow, missing a key, or rate-limited, the ball keeps its fallback commentary line. Wicket push alerts are also best-effort so a push failure never stops the match.

For WebSocket reconnects (/ws?matchId=demo&since=<seq>):

1. Check /ws, matchId, and since.
2. Add the client to this instance's match group with replay mode on.
3. Fetch balls from MongoDB where seq > since, sorted ascending.
4. Buffer any new live balls arriving during replay.
5. Send the missed balls in strict sequence order, then switch back to normal live updates.

If a slow client builds up too much buffered data, the server closes it with code 1013 so it can reconnect and catch up from MongoDB.

## Redis Pub/Sub and Leader Lease

broadcast.js sends events to clients connected to its own process first, then publishes ball, chat, or commentary events to Redis (match-events). Other backend instances receive those messages and forward them only to their own local clients without republishing (which prevents echo loops).

Redis Pub/Sub only delivers to currently connected instances and is not a ball-history store. Reconnect replay still reads from MongoDB.

When Redis is configured, the automatic demo simulator uses a token-owned Redis lease:

- Only one instance holds the lease and renews it periodically.
- Renew and release both check the owner token.
- If an instance loses leadership, it stops generating balls and retries election.
- Graceful shutdown releases the lease; on a crash, the lease expires so another instance can take over.

## Auth, Chat, and AI Details

- Public signup (POST /api/auth/signup) only creates fan accounts; admin role cannot be passed in from signup.
- Protected routes check a JWT (verifyJWT), and simulator HTTP controls also require the admin role.
- Chat messages are rate-limited per user and checked by moderation before being saved or broadcast.
- Ask the Match reads stored match data from MongoDB and refuses questions that do not have backing data instead of making up numbers.
- Innings summaries are generated and saved after each innings finishes.
- Offline mode caches the built app shell via the service worker and saves a recent public scorecard snapshot locally (predictions, chat, and fresh AI Q&A still need internet).
- Voice Q&A uses browser Speech Recognition when available; the user can edit the transcript before sending it to the same Ask the Match API.

## Data Model (MongoDB / Mongoose)

All schemas live in backend/src/models/:

| Model (File) | Purpose | Key Fields | Indexes |
| --- | --- | --- | --- |
| Match (match.model.js) | Match state, teams, current score, sequence counter, innings history | matchId (String), title, teams (array of 2 with name, shortName, players), status, currentInnings (default 1), maxOvers (default 20), score (runs, wickets, legalBalls), inningsHistory, nextSeq (default 1), strikerIndex, nonStrikerIndex, nextBatterIndex | matchId (unique) |
| Ball (ball.model.js) | Every persisted delivery in order | matchId, seq (min 1), innings, over, ballInOver, battingTeam, bowlingTeam, batter, bowler, batterRuns, extraRuns, extraType (nullable enum), totalRuns, isLegal, isWicket, wicketType, commentary, commentaryStatus (pending / ai / fallback), createdAt | { matchId: 1, seq: 1 } (unique), { matchId: 1, innings: 1, over: 1 } |
| User (user.model.js) | Fan and admin accounts | name (2-50 chars), email (lowercase, trimmed), password (min 8 chars, select: false), role (default fan) | email (unique) |
| Prediction (prediction.model.js) | Over run-bucket guesses and scores | matchId, userId (ref User), innings, over, bucket, actualBucket (default null), points (default 0), status (pending / scored) | { matchId: 1, innings: 1, over: 1, userId: 1 } (unique, one_prediction_per_user_per_over), { matchId: 1, points: -1 } |
| Chat (chat.model.js) | Saved fan chat messages | matchId, userId (ref User), userName (max 50), text (max 500), timestamps | { matchId: 1, createdAt: -1 } |
| InningsSummary (inningsSummary.model.js) | Post-innings recap | matchId, innings, battingTeam, summary (max 1000), highlights (array of 3 strings), finalScore (runs, wickets, overs, legalBalls), source (ai / fallback), timestamps | { matchId: 1, innings: 1 } (unique) |
| Subscription (subscription.model.js) | Browser Web Push subscriptions | userId, endpoint, keys (p256dh, auth), matchIds (ObjectId array; empty means all matches), userAgent, timestamps | userId, endpoint (unique), { matchIds: 1 } |

## Trade-offs

- MongoDB for ball replay instead of Redis Streams: Keeping replay in MongoDB means one source of truth and simpler recovery. Redis Pub/Sub only handles live forwarding between instances. The trade-off is extra DB reads when many fans reconnect at once.
- Async commentary with fallback instead of blocking the ball: Fans always get scores on time even when Gemini is slow, unconfigured, or hits a free-tier rate limit. The trade-off is that some balls initially show a plain fallback line.
- Grounded Q&A instead of free-form LLM chat: Answering only from stored MongoDB data keeps stats accurate and stops hallucinated numbers. The trade-off is that it refuses questions outside the saved fields (like toss details).
- Local match lock + Redis leader lease instead of a full distributed lock everywhere: Good enough to stop duplicate automatic demo balls across multiple instances during a solo build. Manual admin-triggered simulator calls are not locked across instances yet.
- REST POST for chat + WebSocket broadcast instead of chat over WS: Reuses standard JWT middleware, validation, rate limiting, and clean HTTP status codes (like 422 for blocked messages). Slightly more overhead than sending raw WS frames, but much easier to debug and test.
- No hardcoded demo/admin login in the repo: Keeping credentials out of public GitHub is safer. Anyone testing the app can sign up quickly from the UI or POST /api/auth/signup.
- Single-instance-friendly defaults and unrun load tests: Per-user rate limits work cleanly on a single instance, though shared Redis counters would be needed for strict cross-instance enforcement. The 50-client latency check and 100k load test have not been run yet.
- Push notifications keyed by MongoDB _id: Match-specific push uses the document _id rather than a route alias like demo, which keeps references consistent in the DB even if URL aliases change.
