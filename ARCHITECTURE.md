# Krikbuzz Live — Architecture

## Overview

Krikbuzz Live is a JavaScript ES-module application:

- `frontend/`: React, Vite and Tailwind CSS; a mobile-first cricket match centre.
- `backend/`: Express REST API, Mongoose models, a `ws` WebSocket hub and demo match simulator.
- **MongoDB:** persistent matches, balls, users, predictions, chats, push subscriptions and summary data.
- **Redis Pub/Sub:** real-time event fan-out between backend instances.
- **Gemini:** optional AI commentary; fallback commentary is used when generation fails or is rate-limited.
- **Browser APIs:** Web Push, Service Worker, Web Speech recognition and speech synthesis.

The important separation is:

- MongoDB saves match data and provides persisted ball replay.
- WebSocket sends live events to browser connections on one backend instance.
- Redis Pub/Sub shares live events between backend instances. Redis is not the ball-history database.

## Architecture diagram

```mermaid
flowchart LR
    BrowserA["Fan browser A"]
    BrowserB["Fan browser B"]

    subgraph A["Backend instance A"]
        APIA["Express REST API"]
        WSA["WebSocket hub"]
        BroadcastA["broadcast.js<br/>local broadcast and Redis subscriber"]
        SimulatorA["Match engine and demo simulator<br/>when this instance owns the lease"]
    end

    subgraph B["Backend instance B"]
        APIB["Express REST API"]
        WSB["WebSocket hub"]
        BroadcastB["broadcast.js<br/>local broadcast and Redis subscriber"]
        SimulatorB["Standby demo simulator"]
    end

    Mongo[("MongoDB<br/>persistent application data<br/>and ball replay")]
    Redis[("Redis<br/>Pub/Sub and simulator lease")]
    Gemini["Gemini API"]
    Push["Web Push service"]

    BrowserA -->|"HTTPS"| APIA
    BrowserA <-->|"WSS"| WSA
    BrowserB -->|"HTTPS"| APIB
    BrowserB <-->|"WSS"| WSB

    APIA --> Mongo
    APIB --> Mongo

    SimulatorA -->|"Persist ball and updated match"| Mongo
    SimulatorA -->|"After persistence: ball event"| BroadcastA
    BroadcastA -->|"Send to local clients"| WSA
    BroadcastA -->|"Publish event"| Redis
    Redis -->|"Deliver remote event"| BroadcastB
    BroadcastB -->|"Send to local clients"| WSB

    WSA -->|"Replay balls after since"| Mongo
    WSB -->|"Replay balls after since"| Mongo

    SimulatorA -.->|"Acquire or renew lease"| Redis
    SimulatorB -.->|"Acquire lease if available"| Redis

    SimulatorA -.->|"Delivery facts for commentary"| Gemini
    SimulatorA -.->|"Best-effort wicket notification"| Push
```

Each backend instance manages its own WebSocket connections. Redis passes events between instances; each instance forwards received events to its own connected clients.

## Server startup

`backend/src/index.js` starts the HTTP server in this order:

1. Connects to MongoDB.
2. Connects to Redis when `REDIS_URL` is configured.
3. Subscribes to the match-events Pub/Sub channel.
4. Initializes the WebSocket hub.
5. Starts the demo match simulator.
6. Begins listening for HTTP and WebSocket traffic.

Without `REDIS_URL`, the app can run in single-instance mode. If `REDIS_URL` is configured but Redis cannot be reached during startup, startup fails instead of silently claiming cross-instance support.

## Logical data model

This diagram shows the logical relationships between the application’s main records. Check the Mongoose schemas for exact field names and whether any data is embedded in another document.

```mermaid
erDiagram
    USER ||--o{ PREDICTION : submits
    MATCH ||--o{ BALL : contains
    MATCH ||--o{ PREDICTION : has
    USER ||--o{ CHAT_MESSAGE : sends
    MATCH ||--o{ CHAT_MESSAGE : contains
    USER ||--o{ PUSH_SUBSCRIPTION : registers
    MATCH ||--o{ INNINGS_SUMMARY : has
```

| Record | Purpose |
|---|---|
| **User** | Fan or admin identity and role. Passwords are stored as hashes, not plaintext. |
| **Match** | Match and innings state used for score calculation and match APIs. |
| **Ball** | A persisted delivery associated with a match. Its sequence increases within that match and is used for ordered replay. |
| **Prediction** | A fan’s prediction associated with a match, innings and over. |
| **Chat message** | A message associated with its author and match. It is moderated before persistence and broadcast. |
| **Push subscription** | A browser’s push subscription associated with a user. |
| **Innings summary** | Summary and highlight data generated and persisted after an innings. Its exact storage shape is defined by the Mongoose schema. |

## Match simulation and persistence

`matchEngine.js` generates a delivery while holding a process-local `withMatchLock` for that match.

The normal ball flow is:

1. Generate the next delivery and assign its next per-match sequence number.
2. Persist the `Ball`.
3. Update and persist the `Match` score and next sequence.
4. Broadcast the saved ball after persistence.
5. Generate commentary asynchronously so AI generation does not block the live score.
6. If the delivery is a wicket, make a best-effort push attempt after the wicket ball and updated match score have been saved.

Score and run rate use legal-ball count. Wides and no-balls do not increase legal balls. Ball replay reads persisted balls from MongoDB, not Redis.

Commentary uses the saved delivery facts. AI output is checked against the delivery facts and persisted before a commentary update is broadcast. If AI generation fails or is rate-limited, the simulator keeps a fallback commentary line.

Push delivery is best-effort. A push failure must not stop match simulation.

## WebSocket replay and ordering

Each backend process has its own local WebSocket clients, grouped by match. When a client connects:

1. Validate the `/ws` path, `matchId` and `since` query parameter.
2. Add the client to that process’s match group with replay mode enabled.
3. Query MongoDB for balls where `seq > since`, sorted in ascending order.
4. Queue replay balls and buffer live balls that arrive while replay is in progress.
5. Send the replayed and buffered events in sequence order, then continue with live updates.

A slow client whose buffer exceeds the configured limit is closed with WebSocket status `1013`. It can reconnect and request persisted balls after its last processed sequence.

MongoDB is the source of replay history; Redis Pub/Sub does not provide replay for disconnected WebSocket clients.

## Redis Pub/Sub fan-out

`broadcast.js` first broadcasts to clients connected to its own process, then publishes ball, chat or commentary events to Redis.

Each backend instance subscribes to the shared match-events channel:

```text
krikbuzz:match-events:v1
```

When an instance receives a remote event, it forwards it to its local WebSocket clients. The received remote event is not published again, preventing a Redis echo loop.

Redis Pub/Sub delivers events to currently connected subscribers; it is not a persistent event log. MongoDB remains the persisted ball replay source. Chat history is loaded from MongoDB after reconnect.

## Simulator leader lease

With Redis configured, the automatic demo simulator uses a token-owned Redis lease:

- One instance acquires the lease and becomes the simulator leader.
- The leader renews the lease periodically.
- Renew and release operations check the owner token.
- If leadership cannot be confirmed, that instance stops generating automatic demo balls and retries election.
- Graceful shutdown releases the lease.
- If a process crashes, the lease expires and a standby instance can take over.

The lease coordinates the **automatic demo simulator**. It is not a distributed lock for every possible admin-triggered simulation request. `withMatchLock` is process-local.

## Authentication and moderation

- Public signup creates fan accounts; a role supplied in public signup input must not grant admin access.
- Protected HTTP routes verify a JWT.
- Admin-only actions, including the simulator HTTP route, require backend role enforcement.
- Chat is moderated before persistence or broadcast.
- Chat is limited to 5 messages per user per 10 seconds.
- Abusive chat content is rejected with HTTP `422`.
- Fan chat is submitted through authenticated HTTP and then broadcast to WebSocket clients.

## AI features

- Ball commentary uses the supplied delivery facts and has fallback commentary if AI generation fails or is rate-limited.
- Ask the Match uses stored match data for factual answers and should refuse unsupported questions rather than inventing statistics.
- Innings summaries are generated and persisted after innings completion.

## Push notifications

- The browser creates a `PushSubscription` after notification permission is granted.
- Authenticated subscription endpoints associate the browser endpoint and keys with a user.
- A persisted wicket triggers an asynchronous, best-effort push attempt.
- Expired provider endpoints are removed.
- Omitting `matchId` from a subscription means all-match wicket notifications.
- A match-specific subscription uses the MongoDB match `_id`, not a public route alias such as `demo`.

## PWA and offline data

The Service Worker handles push notifications and app-shell caching. It caches the built application shell and static assets, not backend API responses.

The frontend stores a last-known public scorecard and limited ball history locally. Offline users can read that saved snapshot; predictions, chat and fresh Ask the Match answers still require connectivity.

## Voice Q&A

Voice input uses the browser’s Speech Recognition API when available. The transcript can be reviewed or edited before being sent to the same grounded Ask the Match API used for typed questions. Speech Synthesis can read the answer aloud. Browser support and microphone permissions vary.

## Trade-offs

| Decision | Benefit | Trade-off or limitation |
|---|---|---|
| MongoDB for persisted match and ball data | Supports scorecards and sequence-based replay from stored records. | Replay depends on database availability and correct sequence queries. |
| WebSocket for live browser updates | Connected fans receive updates without polling for every ball. | Each backend instance manages its own browser connections. |
| Redis Pub/Sub between backend instances | Shares live events across instances. | Pub/Sub is not persistent history; MongoDB is still needed for ball replay. |
| Redis lease for the automatic simulator | Coordinates a leader and allows a standby instance to take over. | Failover may involve a short interval; it does not lock every admin-triggered simulation request. |
| Gemini with fallback commentary | AI commentary can be used when available without making the feed fully dependent on it. | External API quotas, latency and availability can affect generated commentary. |
| Service Worker and browser speech APIs | Adds offline viewing and voice features without a separate voice backend. | Offline data can be stale; browser support and permissions vary. |

## Verification scope

Two local backend instances were tested for Redis **score-event fan-out** and automatic simulator leader failover. This was not a 50-client latency benchmark or a 100,000-connection load test. Cross-instance chat, commentary and reconnect replay have not been separately verified.
