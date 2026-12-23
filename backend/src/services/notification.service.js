import webPush, { webPushConfigured } from "../config/webpush.js";
import Subscription from "../models/subscription.model.js";

const BATCH_SIZE = 50;

function makeWicketPayload(ball, match) {
  const runs = Number(match?.score?.runs);
  const wickets = Number(match?.score?.wickets);
  const legalBalls = Number(match?.score?.legalBalls);

  const overs = Number.isSafeInteger(legalBalls) && legalBalls >= 0
    ? `${Math.floor(legalBalls / 6)}.${legalBalls % 6}`
    : null;

  const scoreText =
    Number.isFinite(runs) && Number.isFinite(wickets)
      ? `${ball.battingTeam} ${runs}/${wickets}${overs ? ` (${overs} ov)` : ""}`
      : "";

  const wicketType = ball.wicketType ? ` (${ball.wicketType})` : "";
  const matchId = String(ball.matchId);

  return {
    title: `${ball.battingTeam || "Match"} wicket!`,
    body: `${ball.batter || "A batter"} is out${wicketType}.${scoreText ? ` ${scoreText}.` : ""}`,
    // Same wicket gets the same tag, so a retry replaces rather than stacks it.
    tag: `wicket-${matchId}-${ball.seq}`,
    renotify: false,
    data: {
      type: "wicket",
      matchId,
      seq: ball.seq,
      url: `/matches/${encodeURIComponent(matchId)}`,
    },
  };
}

async function sendToSubscription(subscription, payload) {
  try {
    await webPush.sendNotification(
      {
        endpoint: subscription.endpoint,
        keys: subscription.keys,
      },
      JSON.stringify(payload)
    );

    return "sent";
  } catch (error) {
    const statusCode = Number(error?.statusCode);

    // Push providers use 404/410 for expired or unsubscribed endpoints.
    if (statusCode === 404 || statusCode === 410) {
      try {
        await Subscription.deleteOne({
          _id: subscription._id,
          endpoint: subscription.endpoint,
        });
      } catch (cleanupError) {
        console.error(
          "Could not remove expired push subscription:",
          cleanupError.message
        );
      }

      return "expired";
    }

    console.error(
      `Push delivery failed (HTTP ${statusCode || "unknown"}):`,
      error?.message
    );

    return "failed";
  }
}

export async function sendWicketNotifications(ball, match) {
  if (!ball?.isWicket || !webPushConfigured || !match?._id) {
    return { sent: 0, failed: 0, expired: 0 };
  }

  // Empty matchIds means the fan subscribed to all matches.
  // Otherwise, matchIds contains this match's MongoDB _id.
  const cursor = Subscription.find({
    $or: [
      { matchIds: { $size: 0 } },
      { matchIds: match._id },
    ],
  })
    .lean()
    .cursor();

  const payload = makeWicketPayload(ball, match);

  let batch = [];
  let sent = 0;
  let failed = 0;
  let expired = 0;

  const sendBatch = async () => {
    if (batch.length === 0) return;

    const results = await Promise.all(
      batch.map((subscription) => sendToSubscription(subscription, payload))
    );

    for (const result of results) {
      if (result === "sent") sent += 1;
      if (result === "failed") failed += 1;
      if (result === "expired") expired += 1;
    }

    batch = [];
  };

  // Stream subscriptions and send in small batches instead of loading all
  // subscriptions or starting an unbounded number of requests at once.
  for await (const subscription of cursor) {
    batch.push(subscription);

    if (batch.length >= BATCH_SIZE) {
      await sendBatch();
    }
  }

  await sendBatch();

  return { sent, failed, expired };
}