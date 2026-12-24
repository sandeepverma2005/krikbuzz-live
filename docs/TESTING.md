# Testing Notes — Krikbuzz Live

## What we ran automatically
From the project root:

```powershell
# Backend tests
cd backend
npm test

# Frontend build
cd ../frontend
npm run build
```

Current status:
- Backend unit tests (`vitest`): **10 passed, 8 todo** (0 failed).
- Frontend production build (`vite build`): passes cleanly.

## Manual checks we completed

### Live updates & WebSocket
- Opened the match centre (`http://localhost:5173/matches/demo`) and confirmed it shows **Live updates connected**.
- Verified that refreshing or reconnecting picks up missed balls from MongoDB in order without duplicates.

### Redis Pub/Sub & failover (2-instance test)
- Ran two backend instances (`PORT=8000` and `PORT=8001`) pointing to the same MongoDB and Redis.
- Confirmed only one instance grabbed the simulator leader lease and generated balls.
- Connected the frontend to `8001` while `8000` was the leader and verified live score updates arrived via Redis Pub/Sub.
- Stopped the leader (`8000`) and confirmed `8001` took over simulation automatically.

### Voice Q&A (Ask the match)
- Tested the **Speak** button on Chrome after confirming the Windows mic wasn't muted.
- Spoken question (*"what is the score today"*) transcribed cleanly into the input box (without auto punctuation, which is standard for browser Web Speech API).
- Submitting returned a real answer from stored match data: *"India are 39/2 after 4.3 overs (run rate 8.67)."*
- Checked the **Listen / Stop** read-aloud controls.

### Chat moderation & rate limiting
- Confirmed abusive messages get rejected with HTTP `422` and are never saved or broadcast.
- Confirmed sending more than 5 messages in 10 seconds triggers the rate limit.

### Pre-push sanity check
- Checked `git status --short` before committing to make sure no `.env` files or secrets are tracked.