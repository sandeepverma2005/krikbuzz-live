# Krikbuzz Live 🏏

**Krikbuzz Live** is a mobile-first cricket match centre for following a match with a real-time scoreboard, ball-by-ball feed, over predictions, leaderboard, fan chat and grounded Ask the Match.

It also includes wicket push notifications, an offline scorecard and voice input for Ask the Match.

## Live Demo

- **Frontend:** https://krikbuzz-live-woad.vercel.app
- **Backend:** https://krikbuzz-live-ce9z.onrender.com
- **Health check:** https://krikbuzz-live-ce9z.onrender.com/api/health
- **WebSocket:** `wss://krikbuzz-live-ce9z.onrender.com/ws`

## Evaluator Test Access

- **Fan account:** Create an account through the app’s signup form using an email address you control. Public signup creates a fan account.
- **Admin account:** Public signup does not grant admin access, and no default admin password is published in this repository. If admin-only testing is needed, the project owner should provide a dedicated temporary test account through the competition’s private channel. Do not put its password in this public README.

## Features

- **Live scoreboard and ball feed** with persisted, increasing per-match ball sequence numbers.
- **WebSocket updates** for connected fans.
- **Reconnect and replay:** missed balls are fetched from MongoDB in sequence order.
- **Legal-ball-aware scoring:** wides and no-balls do not count as legal balls.
- **Fan predictions:** choose a runs bucket for an upcoming over.
- **Leaderboard:** points are awarded after the over is scored.
- **Authenticated fan chat** with rate limiting and moderation.
- **Ask the Match:** answers factual questions using stored match data and should refuse unsupported questions rather than invent statistics.
- **AI-assisted ball commentary** with fallback commentary if AI generation is unavailable or rate-limited.
- **Wicket push notifications** through browser Web Push.
- **Offline scorecard:** the last saved scorecard can be viewed offline.
- **Voice Ask the Match:** speak a question, review or edit its transcript, and optionally listen to the answer.
- **Redis Pub/Sub:** forwards live events between backend instances.
- **Simulator leader lease:** coordinates which instance runs the automatic demo simulator.

## Technology Stack

| Area | Technology |
|---|---|
| Frontend | React, Vite, Tailwind CSS, JavaScript |
| Backend | Node.js, Express, JavaScript ES modules |
| Database | MongoDB, Mongoose |
| Live browser connection | WebSocket using `ws` |
| Cross-instance event fan-out | Redis Pub/Sub |
| AI commentary | Gemini |
| Authentication | JWT, bcrypt |
| Push notifications | Web Push, VAPID, Service Worker |
| Voice | Browser Speech Recognition and Speech Synthesis APIs |
| Deployment | Vercel frontend, Render backend, Upstash Redis |

## Architecture

```mermaid
flowchart LR
    BrowserA["Fan browser A"]
    BrowserB["Fan browser B"]

    subgraph A["Backend instance A"]
        APIA["Express REST API"]
        WSA["WebSocket hub"]
        BroadcastA["Local broadcast"]
        SimulatorA["Demo simulator<br/>when lease owner"]
    end

    subgraph B["Backend instance B"]
        APIB["Express REST API"]
        WSB["WebSocket hub"]
        BroadcastB["Local broadcast"]
        SimulatorB["Standby simulator"]
    end

    Mongo[("MongoDB<br/>persistent data and ball replay")]
    Redis[("Redis<br/>Pub/Sub and simulator lease")]

    BrowserA -->|"HTTPS"| APIA
    BrowserA <-->|"WSS"| WSA
    BrowserB -->|"HTTPS"| APIB
    BrowserB <-->|"WSS"| WSB

    APIA --> Mongo
    APIB --> Mongo

    SimulatorA -->|"Persist ball and match first"| Mongo
    SimulatorA -->|"Saved ball event"| BroadcastA
    BroadcastA --> WSA
    BroadcastA -->|"Publish event"| Redis
    Redis -->|"Forward remote event"| BroadcastB
    BroadcastB --> WSB

    SimulatorA -.->|"Lease"| Redis
    SimulatorB -.->|"Acquire lease if available"| Redis
```

For the data model, replay design and trade-offs, see [ARCHITECTURE.md](./ARCHITECTURE.md).

### MongoDB, WebSocket and Redis have different jobs

- **MongoDB** persists match data and balls. It is also the source used to replay missed balls after reconnect.
- **WebSocket (`ws`)** maintains a live connection between a browser and one backend instance.
- **`broadcast.js`** sends events to WebSocket clients connected to the same backend process.
- **Redis Pub/Sub** forwards live events between backend instances so each instance can notify its own connected clients.
- Redis Pub/Sub is **not** the ball-history database. Reconnect replay reads persisted balls from MongoDB.

## How a Live Ball Reaches Fans

1. The demo simulator generates the next delivery.
2. The match engine assigns the ball an increasing sequence number for that match.
3. The ball is saved in MongoDB, and the match score and next sequence number are updated.
4. After persistence, the backend broadcasts the saved ball to clients connected to that instance.
5. The event is published to Redis so other backend instances can forward it to their local clients.
6. Commentary is generated asynchronously; the live score does not wait for AI generation.
7. If the saved ball is a wicket, a best-effort push notification is triggered.

The automatic simulator uses a **2-second interval**. Actual timing depends on the database, network and server. This interval is not a multi-client performance benchmark.

## Reconnect and Missed-Ball Replay

The client remembers its last processed ball sequence and reconnects with a URL such as:

```text
wss://your-backend.example/ws?matchId=demo&since=8700
```

The server then:

1. Registers the socket in replay mode.
2. Reads MongoDB balls with `seq > since`, sorted in ascending sequence order.
3. Queues live balls received while history is replayed.
4. Sends replayed and queued balls in sequence order, then continues with live updates.

MongoDB provides durable ball replay. Redis Pub/Sub does not replay messages missed while a subscriber is disconnected.

## Score Calculation

- The total score increases by the delivery’s total runs.
- A wicket increases the wicket count.
- Only a **legal delivery** increases the legal-ball count.
- Overs are derived from legal balls. For example, 9 legal balls is `1.3` overs.
- Run rate is calculated as:

```text
run rate = total runs × 6 ÷ legal balls
```

Wides and no-balls do not increase the legal-ball count.

## Predictions and Scoring

Before an over starts, a fan predicts one of these run buckets:

```text
0-5 | 6-10 | 11+
```

- One prediction is allowed per fan for each innings and over.
- Predictions lock when that over starts.
- Correct bucket: **10 points**
- Adjacent bucket: **3 points**
- Other bucket: **0 points**

The leaderboard displays the resulting points.

## Authentication and Roles

- Signup and login return a JWT token and public user information.
- Protected API requests use:

```http
Authorization: Bearer <token>
```

- Public signup creates a **fan** account.
- A role sent in a public signup request must not grant admin access.
- Admin-only actions are enforced on the backend; hiding an admin control in the frontend is not authorization.

## Chat and Moderation

- Reading recent chat history is public.
- Sending a message requires a Bearer token.
- Chat is rate-limited to **5 messages per user per 10 seconds**.
- Moderation runs before the message is saved or broadcast.
- Abusive messages are rejected with HTTP `422`.
- Accepted messages are persisted and delivered to connected fans in real time.

The moderation implementation lives in `backend/src/services/moderation.service.js`.

## AI Commentary and Ask the Match

### Commentary

Commentary uses facts for the particular delivery and runs asynchronously so an AI delay does not block the live score.

If Gemini is unavailable, rate-limited, fails or returns unusable commentary, the backend uses fallback commentary. Not every commentary line should be described as AI-generated.

### Ask the Match

Ask the Match uses stored match data for factual answers. It should answer supported questions and refuse unsupported questions instead of inventing statistics.

The endpoint response has this shape:

```json
{ "answer": "..." }
```

Voice input produces a transcript that can be reviewed or edited before it is sent through the same Ask the Match API as a typed question.

## Push Notifications, PWA and Voice

### Wicket push notifications

A browser can subscribe after the user grants notification permission. After a wicket is persisted, the backend attempts to send a push notification. Push delivery is best-effort and must not block match scoring.

### Offline scorecard

The Service Worker caches the application shell and static assets. The frontend stores the last-known scorecard locally. Offline mode can show that saved scorecard, but fresh scores, chat, predictions and Ask requests require connectivity.

### Voice

Voice input uses the browser’s Speech Recognition API when available. Speech Synthesis can read answers aloud. Browser support, microphone permission and network behavior vary.

## API Reference

The backend origin is:

```text
https://krikbuzz-live-ce9z.onrender.com
```

The HTTP paths below include the `/api` prefix.

### Health

#### `GET /api/health`

Returns exactly:

```json
{ "status": "ok" }
```

### Signup

#### `POST /api/auth/signup`

Request:

```json
{
  "name": "Fan Name",
  "email": "fan@example.com",
  "password": "your-password"
}
```

Success response:

```json
{
  "token": "<jwt>",
  "user": {
    "id": "<user-id>",
    "name": "Fan Name",
    "email": "fan@example.com",
    "role": "fan"
  }
}
```

### Login

#### `POST /api/auth/login`

Request:

```json
{
  "email": "fan@example.com",
  "password": "your-password"
}
```

Success response:

```json
{
  "token": "<jwt>",
  "user": {
    "id": "<user-id>",
    "name": "Fan Name",
    "email": "fan@example.com",
    "role": "fan"
  }
}
```

### Current user

#### `GET /api/auth/me`

Requires Bearer authentication.

### Matches

#### `GET /api/matches`

Returns:

```json
{ "matches": [] }
```

#### `GET /api/matches/:id/balls?since=<seq>`

Returns persisted balls with a sequence number greater than `since`, in ascending sequence order:

```json
{ "balls": [] }
```

`since` defaults to `0` and must be a non-negative safe integer.

#### `POST /api/matches/:id/simulate`

Requires an authenticated admin. An unauthenticated request or fan account must not be allowed to generate a ball.

### Predictions and leaderboard

#### `POST /api/matches/:id/predictions`

Requires Bearer authentication.

Request:

```json
{
  "innings": 1,
  "over": 5,
  "bucket": "6-10"
}
```

Allowed buckets are `"0-5"`, `"6-10"` and `"11+"`.

#### `GET /api/matches/:id/leaderboard`

Returns:

```json
{ "leaderboard": [] }
```

### Chat

#### `GET /api/matches/:id/chat?limit=50`

Returns recent chat messages:

```json
{ "messages": [] }
```

#### `POST /api/matches/:id/chat`

Requires Bearer authentication.

Request:

```json
{ "text": "Good shot!" }
```

### Ask the Match and summaries

#### `POST /api/matches/:id/ask`

Request:

```json
{ "question": "What is the current score?" }
```

Response:

```json
{ "answer": "..." }
```

#### `GET /api/matches/:id/summaries?innings=<number>`

Returns stored summaries:

```json
{ "summaries": [] }
```

### Push notifications

#### `GET /api/notifications/public-key`

Returns the public VAPID key when push notifications are configured:

```json
{ "publicKey": "<public-vapid-key>" }
```

#### `POST /api/notifications/subscribe`

Requires Bearer authentication and saves a browser subscription.

#### `DELETE /api/notifications/subscribe`

Requires Bearer authentication and removes a browser subscription.

### WebSocket

Connect using the public match ID and the last processed ball sequence:

```text
wss://your-backend.example/ws?matchId=demo&since=8700
```

Messages include:

- **Ball:** `type: "ball"` with the public ball fields and increasing integer `seq`.
- **Chat:** `type: "chat"` with a `message` object.
- **Commentary:** `type: "commentary"` with `matchId`, `seq`, `commentary` and `source`.

## Repository Structure

```text
krikbuzz-live/
├── ARCHITECTURE.md
├── backend/
│   ├── src/
│   │   ├── config/          # Gemini and Web Push configuration
│   │   ├── controllers/     # HTTP request handlers
│   │   ├── db/              # MongoDB and Redis connections
│   │   ├── middlewares/     # Authentication, validation and rate limits
│   │   ├── models/          # Mongoose models
│   │   ├── routes/          # Express routes
│   │   ├── services/        # Match, prediction, chat and AI logic
│   │   ├── simulator/       # Demo match simulator and match engine
│   │   ├── sockets/         # WebSocket hub, replay and broadcasts
│   │   └── index.js         # Backend entry point
│   ├── tests/
│   ├── .env.example
│   └── package.json
├── frontend/
│   ├── public/
│   │   ├── icons/
│   │   ├── manifest.webmanifest
│   │   └── sw.js
│   ├── src/
│   │   ├── components/
│   │   ├── context/
│   │   ├── hooks/
│   │   ├── pages/
│   │   ├── services/
│   │   └── utils/
│   ├── index.html
│   └── package.json
├── docs/
│   ├── API.md
│   ├── SCALING.md
│   └── TESTING.md
├── .gitignore
├── docker-compose.yml
└── README.md
```

## Local Development

### Prerequisites

- Node.js 20 or later
- MongoDB
- Redis for multi-instance Pub/Sub testing
- Gemini key for Gemini-powered commentary; fallback commentary is available
- VAPID keys for real browser push notifications

### 1. Clone the repository

```bash
git clone https://github.com/sandeepverma2005/krikbuzz-live.git
cd krikbuzz-live
```

### 2. Configure the backend

```bash
cd backend
npm install
```

Copy `backend/.env.example` to `backend/.env`.

PowerShell, from `backend/`:

```powershell
Copy-Item .env.example .env
```

macOS/Linux, from `backend/`:

```bash
cp .env.example .env
```

Use local values in `backend/.env`. Example values for `backend/.env.example`:

```env
PORT=8000
NODE_ENV=development
MONGODB_URI=mongodb://127.0.0.1:27017
CORS_ORIGIN=http://localhost:5173
ACCESS_TOKEN_SECRET=replace-with-a-long-random-secret
ACCESS_TOKEN_EXPIRY=1d
REDIS_URL=
GEMINI_API_KEY=
GEMINI_MODEL=gemini-3.5-flash-lite
GEMINI_TIMEOUT_MS=25000
VAPID_PUBLIC_KEY=
VAPID_PRIVATE_KEY=
VAPID_SUBJECT=mailto:your-email@example.com
```

The database name is defined in `backend/src/constants.js`. Use a MongoDB URI format accepted by `backend/src/db/index.js`.

To generate local VAPID keys, run this from `backend/`:

```bash
npx web-push generate-vapid-keys
```

Keep real credentials in your local environment or the hosting provider’s secret settings. **Do not commit `backend/.env`, MongoDB credentials, Redis URLs or passwords, JWT secrets, Gemini keys or VAPID private keys.**

Start the backend:

```bash
npm run dev
```

The local API and WebSocket use port `8000` by default.

### 3. Configure the frontend

In a separate terminal, go to `frontend/` and create a `.env` file:

```env
VITE_API_BASE_URL=http://localhost:8000/api
VITE_WS_URL=ws://localhost:8000/ws
```

Install dependencies and start Vite:

```bash
cd frontend
npm install
npm run dev
```

Open the Vite URL shown in the terminal, normally:

```text
http://localhost:5173
```

Restart Vite after changing a frontend environment variable.

### 4. Redis for local development

Without `REDIS_URL`, the backend can run in single-instance mode. Redis is needed to test cross-instance Pub/Sub and automatic simulator leadership. When `REDIS_URL` is configured, Redis must be reachable for backend startup.

If Docker is installed, start a local Redis instance with:

```bash
docker run -d --name krikbuzz-redis -p 6379:6379 redis:7-alpine
```

For another Redis provider, set its connection URL as `REDIS_URL`. Do not put Redis credentials in frontend variables.

## Environment Variables

### Backend

| Variable | Purpose |
|---|---|
| `PORT` | HTTP/WebSocket server port; the hosting platform may supply this in production |
| `NODE_ENV` | Runtime environment |
| `MONGODB_URI` | MongoDB connection URI |
| `CORS_ORIGIN` | Allowed frontend origin |
| `ACCESS_TOKEN_SECRET` | Secret used to sign JWTs |
| `ACCESS_TOKEN_EXPIRY` | JWT lifetime, for example `1d` |
| `REDIS_URL` | Redis connection URL for Pub/Sub and simulator lease |
| `GEMINI_API_KEY` | Optional key for Gemini-powered commentary |
| `GEMINI_MODEL` | Configured Gemini model |
| `GEMINI_TIMEOUT_MS` | Gemini request timeout |
| `VAPID_PUBLIC_KEY` | Web Push public key |
| `VAPID_PRIVATE_KEY` | Web Push private key; keep secret |
| `VAPID_SUBJECT` | Web Push contact URI, usually `mailto:...` |

### Frontend

| Variable | Example | Purpose |
|---|---|---|
| `VITE_API_BASE_URL` | `https://backend.example/api` | Public backend API URL |
| `VITE_WS_URL` | `wss://backend.example/ws` | Public secure WebSocket URL |

Vite variables are available in the browser build. **Never put API keys, database credentials, JWT secrets, Redis credentials or VAPID private keys in a `VITE_` variable.**

## Tests and Build

From `backend/`:

```bash
npm test
```

From `frontend/`:

```bash
npm run build
```

The latest reported backend test result is:

```text
Test Files 2 passed | 8 skipped (10)
Tests 10 passed | 8 todo (18)
```

The eight TODO tests are not implemented test coverage. The frontend production build has passed.

For offline scorecard testing, use the production build preview rather than the Vite development server:

```bash
cd frontend
npm run build
npm run preview
```

## Validation Status

This status reflects project-owner testing; it is not an independent audit.

### Reported verified on the deployed production link

- Live match page, scoreboard and WebSocket connection
- Signup and login
- Predictions and leaderboard
- Real-time fan chat

### Reported verified locally

- Ball replay and reconnect behavior
- Prediction locking and scoring
- Chat moderation and rate-limit behavior
- Ask the Match with supported and unsupported questions
- Gemini commentary and fallback behavior
- Wicket push notification using a real wicket
- Offline scorecard using a production preview build
- Voice input and answer playback controls on localhost
- Two local backend instances receiving score fan-out through Redis
- Automatic simulator lease failover after stopping the leader

Voice, push notifications and offline behavior were tested locally, not confirmed as production-tested. Browser permissions and origin behavior may differ on the deployed domain.

## Deployment

The live deployment uses:

- **Frontend:** Vercel
- **Backend:** Render
- **Redis:** Upstash
- **MongoDB:** configured MongoDB deployment

### Frontend deployment

Configure the Vercel project with `frontend/` as its root directory:

- Build command: `npm run build`
- Output directory: `dist`

Set these Vercel environment variables:

```env
VITE_API_BASE_URL=https://krikbuzz-live-ce9z.onrender.com/api
VITE_WS_URL=wss://krikbuzz-live-ce9z.onrender.com/ws
```

Vite applies these values during the build. Redeploy after changing them.

### Backend deployment

Configure the Render Web Service with `backend/` as its root directory:

- Build command: `npm ci`
- Start command: `npm start`
- Health-check path: `/api/health`

Configure backend environment variables in the hosting provider dashboard. Set `CORS_ORIGIN` to the exact frontend origin:

```text
https://krikbuzz-live-woad.vercel.app
```

Keep secrets on the backend host. Do not commit `.env` files.

The backend needs a long-running Node.js process for the WebSocket hub and simulator. It should not be deployed as short-lived serverless functions.

## Scaling and Known Limitations

- Two local backend instances were tested for Redis score-event fan-out and automatic simulator leader failover.
- A **50-client latency benchmark has not been reported**.
- A **100,000-connected-client load test has not been run**.
- Redis Pub/Sub is transient. A disconnected instance does not receive old Pub/Sub messages; ball recovery uses MongoDB.
- `withMatchLock` is process-local. The Redis lease coordinates the automatic demo simulator; it does not make every admin-triggered simulation request globally exclusive across instances.
- Do not claim chat rate limits are globally coordinated across instances unless the rate-limit storage and behavior have been verified for that setup.
- Cross-instance chat, commentary and reconnect replay have not been separately verified.
- At larger scale, likely pressure points include WebSocket connection capacity, outbound bandwidth, Redis event fan-out and MongoDB load during reconnect storms.

Do not claim a particular large-user capacity without measuring it under a load test.

## AI Usage Log

| Tool or service | Use |
|---|---|
| ChatGPT | Used as an AI coding assistant for implementation support, troubleshooting, architecture explanations and documentation. |
| Gemini AI assistant | Used for implementation support, troubleshooting and documentation assistance. |
| Gemini API at runtime | Optional ball-commentary generation using the configured `gemini-3.5-flash-lite` model. This is separate from the AI coding assistants used during development. |

AI tools assisted with development; the project is not represented as entirely hand-written. The backend tests, frontend build and manual checks listed above are the reported validation. The eight TODO tests are not completed coverage.

## Walkthrough Notes

Key points to explain:

1. **Live ball:** save the ball and updated match data first; then broadcast the saved event.
2. **Reconnect:** the client sends its last sequence; MongoDB replays later balls in order.
3. **WebSocket:** sends updates to clients connected to one backend instance.
4. **Redis:** forwards live events between backend instances; it is not persistent match history.
5. **AI guardrails:** commentary uses delivery facts and falls back when generation fails; Ask the Match uses stored data and should refuse unsupported facts.
6. **Honest scale status:** two-instance fan-out and simulator failover were locally verified; a 50-client benchmark and 100,000-client load test were not run.
7. **AI disclosure:** AI tools assisted with implementation and debugging; be ready to explain the code and trade-offs honestly.

## Additional Documentation

- [API Reference](docs/API.md)
- [Architecture](./ARCHITECTURE.md)
- [Scaling Notes](docs/SCALING.md)
- [Testing Guide](docs/TESTING.md)
### Chat Moderation

Fan chat moderation is isolated to **Groq** (`FAN_CHAT_AI_KEY`, `FAN_CHAT_AI_URL`, `FAN_CHAT_AI_MODEL`, default model `openai/gpt-oss-120b`) in `backend/src/services/moderation.service.js`, with a `3s` timeout and fail-open fallback so Gemini `429` quota limits or upstream errors do not trigger `503` responses on chat posts. Flagged messages still return `422`.
