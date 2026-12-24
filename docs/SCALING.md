# Krikbuzz Live — Scaling and Production Limits

## Current distributed design
Each backend process:
- Holds its own WebSocket connections in memory.
- Immediately broadcasts to its own local fans.
- Publishes ball, chat, and commentary events to Redis Pub/Sub for cross-instance fan-out.
- Uses a token-owned Redis leader lease so only one instance runs the automatic demo simulator at a time.

## Source of truth
- **MongoDB** is the persistent source of truth for matches, ball replay (`seq > since`), chat history, predictions, users, and summaries.
- **Redis Pub/Sub** handles low-latency fan-out to currently connected instances and is not a persistent event log.

## Failure handling and backpressure
- Slow WebSocket clients whose buffered data exceeds the configured limit are closed with status `1013` and replay missed balls from MongoDB on reconnect.
- If the leader backend crashes or stops, its Redis lease expires/releases and a standby instance automatically takes over demo simulation.
- AI commentary failures or rate limits fall back gracefully without blocking match updates.
- Wicket push notifications are best-effort and never stop simulation.

## Production considerations
- Terminate TLS (HTTPS/WSS) at a reverse proxy or load balancer.
- Scale WebSocket servers horizontally behind a load balancer with `REDIS_URL` configured across all instances.
- Use a managed MongoDB replica set and managed Redis for high availability.