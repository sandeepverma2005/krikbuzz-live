import "dotenv/config";
import * as webPush from "web-push";

const vapidPublicKey = process.env.VAPID_PUBLIC_KEY?.trim() || "";
const vapidPrivateKey = process.env.VAPID_PRIVATE_KEY?.trim() || "";
const vapidSubject = process.env.VAPID_SUBJECT?.trim() || "";

const missingValues = [];

if (!vapidPublicKey) missingValues.push("VAPID_PUBLIC_KEY");
if (!vapidPrivateKey) missingValues.push("VAPID_PRIVATE_KEY");
if (!vapidSubject) missingValues.push("VAPID_SUBJECT");

let webPushConfigured = false;

if (missingValues.length === 0) {
  // Invalid VAPID configuration ho to startup par error milega.
  webPush.setVapidDetails(
    vapidSubject,
    vapidPublicKey,
    vapidPrivateKey
  );

  webPushConfigured = true;
} else {
  // Push configuration ke bina backend normal features chala sakta hai.
  console.warn(
    `[web-push] Push notifications disabled; missing: ${missingValues.join(", ")}`
  );
}

export { webPushConfigured, vapidPublicKey };
export default webPush;