import api from "./api.js";

function getServiceWorkerPath() {
    const baseUrl = import.meta.env.BASE_URL || "/";
    const baseUrlObject = new URL(baseUrl, window.location.origin);
    return new URL("sw.js", baseUrlObject).pathname;
}

export function isPushSupported() {
    return (
        typeof window !== "undefined" &&
        typeof navigator !== "undefined" &&
        "Notification" in window &&
        "serviceWorker" in navigator &&
        "PushManager" in window
    );
}

async function registerServiceWorker() {
    const workerPath = getServiceWorkerPath();
    return navigator.serviceWorker.register(workerPath);
}

export async function getCurrentPushSubscription() {
    if (!isPushSupported()) {
        return null;
    }

    // Registering the worker does not ask the user for notification permission.
    const registration = await registerServiceWorker();
    return registration.pushManager.getSubscription();
}

function urlBase64ToUint8Array(base64String) {
    const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
    const base64 = (base64String + padding)
        .replace(/-/g, "+")
        .replace(/_/g, "/");
    const rawData = window.atob(base64);
    const output = new Uint8Array(rawData.length);

    for (let index = 0; index < rawData.length; index += 1) {
        output[index] = rawData.charCodeAt(index);
    }

    return output;
}

export async function enableWicketAlerts() {
    if (!isPushSupported()) {
        throw new Error("Push notifications are not supported in this browser.");
    }

    let permission = Notification.permission;

    // This function is called from the user's button click.
    if (permission === "default") {
        permission = await Notification.requestPermission();
    }

    if (permission !== "granted") {
        if (permission === "denied") {
            throw new Error(
                "Notifications are blocked. Allow them in your browser site settings."
            );
        }
        throw new Error("Please allow browser notifications to continue.");
    }

    const registration = await registerServiceWorker();
    let subscription = await registration.pushManager.getSubscription();

    if (!subscription) {
        const { data } = await api.get("/notifications/public-key");
        if (!data?.publicKey) {
            throw new Error("Could not load the push notification public key.");
        }

        subscription = await registration.pushManager.subscribe({
            userVisibleOnly: true,
            applicationServerKey: urlBase64ToUint8Array(data.publicKey),
        });
    }

    // matchId is intentionally omitted: this subscribes this browser to all
    // matches, without confusing the public route id ("demo") with a Mongo _id.
    await api.post("/notifications/subscribe", {
        subscription: subscription.toJSON(),
    });

    return subscription;
}

export async function disableWicketAlerts() {
    if (!isPushSupported()) {
        return false;
    }

    const workerPath = getServiceWorkerPath();
    const registration = await navigator.serviceWorker.getRegistration(workerPath);
    if (!registration) {
        return false;
    }

    const subscription = await registration.pushManager.getSubscription();
    if (!subscription) {
        return false;
    }

    // Remove it from the backend first. If this request fails, keep the local
    // browser subscription so the user can retry.
    await api.delete("/notifications/subscribe", {
        data: { endpoint: subscription.endpoint },
    });

    await subscription.unsubscribe();
    return true;
}