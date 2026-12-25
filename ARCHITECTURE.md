# Krikbuzz Live — Architecture

## 1. Overview

Krikbuzz Live is a mobile-first cricket match centre. Its backend stores match data, serves the REST API, manages WebSocket connections and coordinates live match events across backend instances.

### Main design decisions

- **MongoDB** is the persistent source for match and ball data, including the data used for reconnect replay.
- **WebSocket** sends live updates from a backend instance to the fans connected to that instance.
- **Redis Pub/Sub** shares live events between backend instances. It does not connect directly to browsers and does not store replay history.
- A token-owned **Redis lease** coordinates which backend instance runs the match simulator.
- The application checks roles and permissions on the server; hiding an admin control in the UI is not authorization.

## 2. High-level architecture

```mermaid
flowchart LR
    Browser["Fan browser<br/>React, Vite and PWA"]

    subgraph A["Backend instance A"]
        APIA["Express REST API"]
        WSA["WebSocket hub"]
        BA["Local broadcast and Redis subscriber"]
        SA["Simulator<br/>only when this instance owns the lease"]
    end

    subgraph B["Backend instance B"]
        APIB["Express REST API"]
        WSB["WebSocket hub"]
        BB["Local broadcast and Redis subscriber"]
        SB["Standby simulator"]
    end

    Mongo[("MongoDB<br/>persistent application data")]
    Redis[("Redis<br/>Pub/Sub and simulator lease")]
    Gemini["Gemini AI"]
    Push["Web Push service"]

    Browser -->|"HTTPS API requests"| APIA
    Browser <-->|"WSS live events"| WSA

    APIA --> Mongo
    APIB --> Mongo

    SA -->|"1. Persist ball and match data"| Mongo
    SA -->|"2. Notify local broadcast service"| BA
    BA --> WSA
    BA -->|"Publish live event"| Redis
    Redis -->|"Deliver event to subscribers on other instances"| BB
    BB --> WSB

    SA -.->|"Acquire or renew simulator lease"| Redis
    SB -.->|"Acquire lease if available"| Redis

    SA -.->|"Delivery facts for commentary"| Gemini
    SA -.->|"Best-effort wicket notification"| Push
```

The diagram shows the cross-instance path conceptually. Each backend instance serves its own REST and WebSocket connections. Redis carries events between backend instances; each instance forwards events to its own connected WebSocket clients.

## 3. Data model

The following is the **logical data model**. Exact field names and schema details are defined by the Mongoose models in the backend source code.

```mermaid
erDiagram
    USER ||--o{ PREDICTION : submits
    MATCH ||--o{ BALL : contains
    MATCH ||--o{ PREDICTION : has
    USER ||--o{ CHAT_MESSAGE : writes
    MATCH ||--o{ CHAT_MESSAGE : contains
    USER ||--o{ PUSH_SUBSCRIPTION : registers
```

| Entity | Purpose |
|---|---|
| **User** | Fan or admin identity. Passwords are stored as hashes, not plaintext. |
| **Match** | Match metadata and the match/innings information used by the score and match APIs. |
| **Ball** | A persisted delivery associated with a match, with an increasing sequence number within that match and the facts needed to update or replay the score. |
| **Prediction** | A fan’s prediction for a match over, plus the information needed to evaluate it and award points. |
| **Chat message** | A message associated with its author and match. It is checked by the moderation and rate-limit logic before it is accepted. |
| **Push subscription** | A browser’s Web Push subscription associated with a user. Push credentials belong in server environment variables, not in source code. |

Important application rules:

- Ball sequence numbers increase within a match so clients can detect which events they have already received.
- Overs and run rate are calculated using **legal deliveries**, not simply the number of deliveries. Six legal balls make an over; run rate is based on runs per legal ball multiplied by six.
- A fan can submit one prediction per over. Predictions lock when that over begins. Scoring is 10 points for correct, 3 for an adjacent result and 0 otherwise.
- Chat is limited to 5 messages per fan per 10 seconds. Abusive content is rejected with HTTP 422.

## 4. Live ball and reconnect flow

### New ball

1. The simulator instance that owns the Redis lease produces the next delivery.
2. The backend assigns the next per-match sequence number and persists the ball and the corresponding match data in MongoDB.
3. The scoring logic calculates the score and over count using legal-delivery rules.
4. After persistence, the local broadcast service sends the event to WebSocket clients connected to that instance.
5. The broadcast service publishes the event on the Redis Pub/Sub channel `krikbuzz:match-events:v1`.
6. Other backend instances receive the Pub/Sub event and forward it to their own connected WebSocket clients.
7. If the delivery is a wicket, the backend also attempts a best-effort Web Push notification after the ball and match are persisted and the local event is broadcast.

### Reconnect and missed-ball replay

1. The client remembers the last ball sequence it received and sends that position as `since` when reconnecting.
2. The backend reads later balls from MongoDB and returns them in increasing sequence order.
3. Live events that arrive while replay is in progress are queued by the reconnect flow.
4. The queued live events are flushed in order so the client can continue from replay to live updates.

MongoDB is the replay source. Redis Pub/Sub is for live server-to-server fan-out; it is not used as the history of missed balls.

## 5. Other feature flows

### Authentication and roles

- Passwords are hashed with bcrypt.
- Authenticated requests use JWTs.
- Admin permissions are checked by backend middleware. The frontend is not trusted to enforce roles.

### Chat

- A fan submits a message to the authenticated backend API.
- The backend applies rate limiting and moderation.
- Accepted messages are persisted and broadcast as live chat events.
- Rejected abusive content returns HTTP 422.

### AI features

- Commentary is generated from the supplied delivery facts and has a fallback path if the AI service is unavailable or rate-limited.
- Ask the Match uses stored match information as its grounding source. It should decline unsupported facts rather than invent statistics.

### PWA, push and voice

- The Service Worker and locally saved scorecard data support the offline scorecard experience.
- Wicket notifications use Web Push and require browser permission and a valid subscription.
- Voice question input and read-aloud use browser speech APIs, so availability can depend on the browser.

## 6. Trade-offs and limitations

| Choice | Benefit | Trade-off or limitation |
|---|---|---|
| MongoDB for persisted match and ball data | Durable data can be queried for scorecards and reconnect replay. | Replay depends on MongoDB availability and query correctness. |
| WebSocket for browser updates | Keeps connected fans updated without polling for every ball. | Every backend instance must manage its own browser connections. |
| Redis Pub/Sub between backend instances | Shares live events without making Redis the browser connection. | Pub/Sub is not the persistent event history. MongoDB remains the source for replay. |
| Redis lease for the simulator | Prevents every backend instance from running the demo simulator at the same time and allows a standby to take over. | A leader change can involve a short failover interval. |
| Gemini with fallback commentary | AI commentary can be used when available without making the match feed depend entirely on it. | External API quotas, latency and availability can affect generated commentary. |
| Browser speech and offline APIs | Adds voice and offline functionality without requiring a separate voice backend. | Browser support and permission settings vary. |

## 7. Deployment and verification notes

- Frontend: Vercel.
- Backend REST API and WebSocket service: Render.
- Shared live-event fan-out and simulator lease: Redis.
- Persistent application data: MongoDB.

Two local backend instances were tested for live **score** fan-out through Redis and simulator leader failover. This is not a 50-client performance benchmark or a 100,000-connection load test. Cross-instance chat, commentary and reconnect replay have not been separately verified and should not be described as tested.

For the actual test results and feature-by-feature status, see [`docs/TESTING.md`](./docs/TESTING.md). For scaling notes, see [`docs/SCALING.md`](./docs/SCALING.md).
