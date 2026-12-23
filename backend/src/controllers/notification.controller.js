import mongoose from "mongoose";
import Subscription from "../models/subscription.model.js";
import {
  vapidPublicKey,
  webPushConfigured,
} from "../config/webpush.js";

function getUserId(req) {
  const value =
    typeof req.user === "string"
      ? req.user
      : req.user?._id ?? req.user?.id ?? req.user?.userId;

  return value ? String(value) : "";
}

function readMatchId(value) {
  if (value === undefined || value === null || value === "") {
    return null;
  }

  const matchId = String(value).trim();

  if (!mongoose.isValidObjectId(matchId)) {
    return false;
  }

  return matchId;
}

export function getVapidPublicKey(req, res) {
  if (!webPushConfigured || !vapidPublicKey) {
    return res.status(503).json({
      message: "Push notifications are not configured.",
    });
  }

  return res.status(200).json({ publicKey: vapidPublicKey });
}

export async function savePushSubscription(req, res, next) {
  try {
    if (!webPushConfigured) {
      return res.status(503).json({
        message: "Push notifications are not configured.",
      });
    }

    const userIdValue = getUserId(req);

    if (!mongoose.isValidObjectId(userIdValue)) {
      return res.status(401).json({ message: "Authentication required." });
    }

    const pushSubscription = req.body?.subscription;
    const endpoint =
      typeof pushSubscription?.endpoint === "string"
        ? pushSubscription.endpoint.trim()
        : "";

    const p256dh = pushSubscription?.keys?.p256dh;
    const auth = pushSubscription?.keys?.auth;

    let parsedEndpoint;

    try {
      parsedEndpoint = new URL(endpoint);
    } catch {
      return res.status(400).json({
        message: "A valid push subscription endpoint is required.",
      });
    }

    if (
      parsedEndpoint.protocol !== "https:" ||
      typeof p256dh !== "string" ||
      !p256dh.trim() ||
      typeof auth !== "string" ||
      !auth.trim()
    ) {
      return res.status(400).json({
        message: "The push subscription endpoint and keys are required.",
      });
    }

    const matchId = readMatchId(req.body?.matchId);

    if (matchId === false) {
      return res.status(400).json({ message: "Invalid matchId." });
    }

    const userId = new mongoose.Types.ObjectId(userIdValue);
    const previous = await Subscription.findOne({ endpoint })
      .select("userId")
      .lean();

    const belongsToSameUser =
      previous && String(previous.userId) === String(userId);

    const update = {
      $set: {
        userId,
        keys: {
          p256dh: p256dh.trim(),
          auth: auth.trim(),
        },
        userAgent: req.get("user-agent") || "",
      },
    };

    if (matchId) {
      const matchObjectId = new mongoose.Types.ObjectId(matchId);

      if (belongsToSameUser) {
        update.$addToSet = { matchIds: matchObjectId };
      } else {
        update.$set.matchIds = [matchObjectId];
      }
    } else {
      // No matchId means this browser is subscribed to all matches.
      update.$set.matchIds = [];
    }

    await Subscription.findOneAndUpdate({ endpoint }, update, {
      new: true,
      upsert: true,
      runValidators: true,
      setDefaultsOnInsert: true,
    });

    return res.status(200).json({
      message: "Push subscription saved.",
      matchId: matchId || null,
    });
  } catch (error) {
    if (error.code === 11000) {
      return res.status(409).json({
        message: "This push subscription is already registered.",
      });
    }

    return next(error);
  }
}

export async function removePushSubscription(req, res, next) {
  try {
    const userIdValue = getUserId(req);

    if (!mongoose.isValidObjectId(userIdValue)) {
      return res.status(401).json({ message: "Authentication required." });
    }

    const endpointValue =
      req.body?.endpoint ?? req.body?.subscription?.endpoint;

    const endpoint =
      typeof endpointValue === "string" ? endpointValue.trim() : "";

    if (!endpoint) {
      return res.status(400).json({ message: "Endpoint is required." });
    }

    const matchId = readMatchId(req.body?.matchId);

    if (matchId === false) {
      return res.status(400).json({ message: "Invalid matchId." });
    }

    const userId = new mongoose.Types.ObjectId(userIdValue);
    const subscription = await Subscription.findOne({ endpoint, userId });

    if (!subscription) {
      return res.status(200).json({ removed: false });
    }

    // Remove only this match when the subscription is match-specific.
    if (matchId && subscription.matchIds.length > 0) {
      const remainingMatchIds = subscription.matchIds.filter(
        (id) => String(id) !== matchId
      );

      if (remainingMatchIds.length === subscription.matchIds.length) {
        return res.status(200).json({ removed: false });
      }

      if (remainingMatchIds.length === 0) {
        await Subscription.deleteOne({ _id: subscription._id, userId });
      } else {
        subscription.matchIds = remainingMatchIds;
        await subscription.save();
      }

      return res.status(200).json({ removed: true });
    }

    // No matchId means remove the whole browser subscription.
    // A global subscription (empty matchIds) is also removed entirely.
    await Subscription.deleteOne({ _id: subscription._id, userId });

    return res.status(200).json({ removed: true });
  } catch (error) {
    return next(error);
  }
}