import { useEffect, useState } from "react";
import { Bell, BellOff } from "lucide-react";

import { getErrorMessage } from "../../services/api.js";
import {
    disableWicketAlerts,
    enableWicketAlerts,
    getCurrentPushSubscription,
    isPushSupported,
} from "../../services/notification.service.js";

const WicketAlerts = ({ isLoggedIn }) => {
    const [supported, setSupported] = useState(() => isPushSupported());
    const [isSubscribed, setIsSubscribed] = useState(false);
    const [checking, setChecking] = useState(true);
    const [busy, setBusy] = useState(false);
    const [feedback, setFeedback] = useState({ type: "", message: "" });

    useEffect(() => {
        let active = true;

        const checkSubscription = async () => {
            const pushSupported = isPushSupported();
            if (!active) return;

            setSupported(pushSupported);
            setFeedback({ type: "", message: "" });

            if (!pushSupported || !isLoggedIn) {
                setIsSubscribed(false);
                setChecking(false);
                return;
            }

            setChecking(true);

            try {
                const subscription = await getCurrentPushSubscription();
                if (active) {
                    setIsSubscribed(Boolean(subscription));
                }
            } catch (error) {
                if (active) {
                    setFeedback({
                        type: "error",
                        message: getErrorMessage(
                            error,
                            "Could not check notification settings."
                        ),
                    });
                }
            } finally {
                if (active) {
                    setChecking(false);
                }
            }
        };

        void checkSubscription();

        return () => {
            active = false;
        };
    }, [isLoggedIn]);

    const handleToggle = async () => {
        setBusy(true);
        setFeedback({ type: "", message: "" });

        try {
            if (isSubscribed) {
                await disableWicketAlerts();
                setIsSubscribed(false);
                setFeedback({
                    type: "success",
                    message: "Wicket alerts are disabled on this browser.",
                });
            } else {
                await enableWicketAlerts();
                setIsSubscribed(true);
                setFeedback({
                    type: "success",
                    message:
                        "Wicket alerts are enabled for all matches on this browser.",
                });
            }
        } catch (error) {
            setFeedback({
                type: "error",
                message: getErrorMessage(
                    error,
                    "Could not update wicket alerts."
                ),
            });
        } finally {
            setBusy(false);
        }
    };

    const notificationsBlocked =
        typeof window !== "undefined" &&
        "Notification" in window &&
        window.Notification.permission === "denied";

    return (
        <section
            className="rounded-2xl border border-white/10 bg-zinc-900 p-4 sm:p-5"
            aria-labelledby="wicket-alerts-title"
        >
            <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                    <h2
                        id="wicket-alerts-title"
                        className="font-semibold text-white"
                    >
                        Wicket alerts
                    </h2>
                    <p className="mt-1 text-sm text-zinc-400">
                        Get browser notifications when a wicket falls in any
                        match.
                    </p>
                </div>

                {isLoggedIn && supported && (
                    <button
                        type="button"
                        onClick={handleToggle}
                        disabled={checking || busy || notificationsBlocked}
                        aria-pressed={isSubscribed}
                        className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-lime-400 px-4 py-2 text-sm font-semibold text-zinc-950 transition hover:bg-lime-300 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                        {isSubscribed ? (
                            <BellOff size={16} aria-hidden="true" />
                        ) : (
                            <Bell size={16} aria-hidden="true" />
                        )}
                        {checking
                            ? "Checking…"
                            : busy
                              ? "Updating…"
                              : isSubscribed
                                ? "Disable alerts"
                                : "Enable alerts"}
                    </button>
                )}
            </div>

            {!isLoggedIn && (
                <p className="mt-3 text-sm text-zinc-400" role="status">
                    Log in to enable wicket alerts on this browser.
                </p>
            )}

            {isLoggedIn && !supported && (
                <p className="mt-3 text-sm text-zinc-400" role="status">
                    Push notifications are not supported by this browser. Use a
                    supported browser over HTTPS or localhost.
                </p>
            )}

            {isLoggedIn && supported && notificationsBlocked && (
                <p className="mt-3 text-sm text-amber-300" role="alert">
                    Notifications are blocked. Allow them in your browser site
                    settings, then try again.
                </p>
            )}

            {feedback.message && (
                <p
                    className={`mt-3 text-sm ${
                        feedback.type === "error"
                            ? "text-red-400"
                            : "text-lime-300"
                    }`}
                    role={feedback.type === "error" ? "alert" : "status"}
                    aria-live="polite"
                >
                    {feedback.message}
                </p>
            )}
        </section>
    );
};

export default WicketAlerts;