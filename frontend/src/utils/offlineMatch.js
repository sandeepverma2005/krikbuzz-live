const CACHE_VERSION = 1;
const STORAGE_PREFIX = "krikbuzz:offline-match:v1:";
const MAX_CACHED_BALLS = 30;

function getStorageKey(matchId) {
  return `${STORAGE_PREFIX}${encodeURIComponent(String(matchId))}`;
}

function isValidBall(ball) {
  const seq = Number(ball?.seq);
  return Number.isSafeInteger(seq) && seq > 0;
}

export function readOfflineMatch(matchId) {
  if (typeof window === "undefined" || !matchId) return null;

  const key = getStorageKey(matchId);

  try {
    const savedValue = window.localStorage.getItem(key);
    if (!savedValue) return null;

    const snapshot = JSON.parse(savedValue);

    if (
      snapshot?.version !== CACHE_VERSION ||
      !snapshot.match ||
      !Array.isArray(snapshot.balls)
    ) {
      window.localStorage.removeItem(key);
      return null;
    }

    const balls = snapshot.balls
      .filter(isValidBall)
      .sort((a, b) => Number(a.seq) - Number(b.seq))
      .slice(-MAX_CACHED_BALLS);

    const sequenceValues = [
      snapshot.lastSeq,
      snapshot.match.lastSeq,
      balls[balls.length - 1]?.seq,
    ]
      .map(Number)
      .filter((value) => Number.isSafeInteger(value) && value >= 0);

    return {
      match: snapshot.match,
      balls,
      lastSeq: Math.max(0, ...sequenceValues),
      savedAt: snapshot.savedAt || null,
    };
  } catch {
    try {
      window.localStorage.removeItem(key);
    } catch {
      // Storage may be unavailable in private browsing modes.
    }

    return null;
  }
}

export function saveOfflineMatch(matchId, match, balls, lastSeq) {
  if (typeof window === "undefined" || !matchId || !match) return;

  const savedBalls = (Array.isArray(balls) ? balls : [])
    .filter(isValidBall)
    .sort((a, b) => Number(a.seq) - Number(b.seq))
    .slice(-MAX_CACHED_BALLS);

  const sequenceValues = [
    lastSeq,
    match.lastSeq,
    savedBalls[savedBalls.length - 1]?.seq,
  ]
    .map(Number)
    .filter((value) => Number.isSafeInteger(value) && value >= 0);

  const snapshot = {
    version: CACHE_VERSION,
    savedAt: new Date().toISOString(),
    lastSeq: Math.max(0, ...sequenceValues),
    match,
    balls: savedBalls,
  };

  try {
    window.localStorage.setItem(
      getStorageKey(matchId),
      JSON.stringify(snapshot)
    );
  } catch (error) {
    console.warn("Could not save the offline scorecard:", error.message);
  }
}