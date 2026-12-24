# Krikbuzz Live — API Reference

## Base URLs
Local HTTP API:
```text
http://localhost:8000/api
```

Local WebSocket:
```text
ws://localhost:8000/ws
```

Production deployment must use HTTPS/WSS.

Most API responses use JSON. Error responses are handled centrally by Express middleware; rely on the documented success contracts below rather than assuming an undocumented error envelope.

## Authentication
Protected HTTP routes use a JWT:
```http
Authorization: Bearer <token>
```

Public signup always creates a `fan`. A client-supplied `role` must not be used to grant admin privileges. Admin access is assigned through a trusted administrative process, not public signup.

Auth success response:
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

## Health
### GET /api/health
Returns:
```json
{
  "status": "ok"
}
```

## Authentication routes
### POST /api/auth/signup
Creates a fan account.
```json
{
  "name": "Fan Name",
  "email": "fan@example.com",
  "password": "example-password"
}
```
Success: `201 Created`, `{ "token": "...", "user": {...} }`.

### POST /api/auth/login
```json
{
  "email": "fan@example.com",
  "password": "example-password"
}
```
Success: `200 OK`, `{ "token": "...", "user": {...} }`.

### GET /api/auth/me
Requires Bearer authentication.
Success: `200 OK`.
```json
{
  "user": {
    "id": "<user-id>",
    "name": "Fan Name",
    "email": "fan@example.com",
    "role": "fan"
  }
}
```

## Matches and balls
### GET /api/matches
Public endpoint. Returns:
```json
{
  "matches": []
}
```
Each match is a public projection, not a raw MongoDB document. Use its public match ID (the live frontend reads `match.id`) in match routes and WebSocket URLs.

### GET /api/matches/:id/balls?since=<seq>
Returns persisted balls whose sequence is greater than `since`, in ascending sequence order:
```json
{
  "balls": []
}
```
- `since` defaults to `0`.
- It must be a non-negative safe integer.
- Ball sequence numbers are per match and increase as deliveries are saved.
- The public ball data includes the delivery facts used by the live feed, such as `matchId`, `seq`, `innings`, `over`, `ballInOver`, team and player names, runs/extras, legality, wicket information and commentary.

### POST /api/matches/:id/simulate
Requires a valid admin Bearer token. Fans and unauthenticated clients cannot use the simulator endpoint.
Success: `201 Created`.
```json
{
  "ball": {}
}
```
The `ball` value is the public ball representation.

## Predictions and leaderboard
### POST /api/matches/:id/predictions
Requires Bearer authentication.
```json
{
  "innings": 1,
  "over": 5,
  "bucket": "6-10"
}
```
Allowed `bucket` values: `"0-5"`, `"6-10"`, `"11+"`.
A fan can make one prediction per innings/over. Predictions lock when the over starts. A duplicate or closed prediction window returns `409 Conflict`.
Success: `201 Created`.
```json
{
  "prediction": {
    "id": "<prediction-id>",
    "matchId": "demo",
    "innings": 1,
    "over": 5,
    "bucket": "6-10",
    "points": 0,
    "status": "<current-status>"
  }
}
```
Scoring: 10 points for the correct bucket, 3 for an adjacent bucket and 0 otherwise.

### GET /api/matches/:id/leaderboard
Public endpoint.
```json
{
  "leaderboard": []
}
```

## Chat
### GET /api/matches/:id/chat?limit=50
Public recent-message history. `limit` defaults to `50` and accepts integers from `1` to `100`. Messages are returned oldest-to-newest.
```json
{
  "messages": []
}
```
A public chat message contains `id`, `matchId`, `userId`, `name`, `text` and `createdAt`.

### POST /api/matches/:id/chat
Requires Bearer authentication.
```json
{
  "text": "Good shot!"
}
```
Successful moderated message: `201 Created`, `{ "message": {...} }`.
- Rate limit: 5 messages per user per 10 seconds.
- Abusive content is blocked with HTTP `422 Unprocessable Entity`.
- Rejected messages are not saved or broadcast.

## Ask the Match and innings summaries
### POST /api/matches/:id/ask
Public question endpoint. The route validates the question and returns the required response shape:
```json
{
  "answer": "India are 39/2 after 4.3 overs (run rate 8.67)."
}
```
Answers are grounded in stored match data; unsupported questions should not be answered with invented statistics.

### GET /api/matches/:id/summaries?innings=<number>
Returns stored innings summaries:
```json
{
  "summaries": []
}
```
`innings` is optional. When supplied, it must be a positive integer. Completed innings can have a summary with three highlights.

## Push notifications
### GET /api/notifications/public-key
Returns the VAPID public key:
```json
{
  "publicKey": "<vapid-public-key>"
}
```
Returns `503` if server-side push is not configured.

### POST /api/notifications/subscribe
Requires Bearer authentication.
```json
{
  "subscription": {
    "endpoint": "[https://push-provider.example/subscription](https://push-provider.example/subscription)",
    "keys": {
      "p256dh": "<browser-key>",
      "auth": "<browser-auth-secret>"
    }
  }
}
```
Optional `matchId` must be a MongoDB ObjectId for a match-specific subscription. Omitting it subscribes this browser to all matches.

### DELETE /api/notifications/subscribe
Requires Bearer authentication.
```json
{
  "endpoint": "[https://push-provider.example/subscription](https://push-provider.example/subscription)"
}
```
Can optionally include a match-specific `matchId`. A successful response contains `{ "removed": true }` or `{ "removed": false }`.

## WebSocket
Connect using a public match ID and the last processed ball sequence:
```text
ws://localhost:8000/ws?matchId=demo&since=8700
```
- `matchId` is required.
- `since` defaults to `0` and must be a non-negative safe integer.
- The feed is public; authenticated HTTP chat is still required to send chat.
- On reconnect, the server replays MongoDB balls with `seq > since`, then sends buffered live balls in sequence order.

## Ball event
A ball message has `type: "ball"` and a monotonically increasing integer `seq`. Other public ball fields are included in the message.
```json
{ "type": "ball", "matchId": "demo", "seq": 8701 }
```

## Chat event
```json
{
  "type": "chat",
  "message": {
    "id": "<chat-id>",
    "matchId": "demo",
    "userId": "<user-id>",
    "name": "Fan Name",
    "text": "Good shot!",
    "createdAt": "<timestamp>"
  }
}
```

## Commentary event
```json
{
  "type": "commentary",
  "matchId": "demo",
  "seq": 8701,
  "commentary": "The batter drives the ball.",
  "source": "ai"
}
```
`source` can identify AI-generated or fallback commentary. Commentary can arrive after its ball message because generation is asynchronous.