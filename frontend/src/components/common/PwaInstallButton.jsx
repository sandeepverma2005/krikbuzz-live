import { useEffect, useState } from "react";
import { Download } from "lucide-react";

const PwaInstallButton = () => {
    const [installPrompt, setInstallPrompt] = useState(null);
    const [installed, setInstalled] = useState(false);
    const [showIosInstructions, setShowIosInstructions] = useState(false);

    useEffect(() => {
        const isStandalone =
            window.matchMedia?.("(display-mode: standalone)")?.matches ||
            window.navigator.standalone === true;

        setInstalled(Boolean(isStandalone));

        const isIos =
            /iphone|ipad|ipod/i.test(window.navigator.userAgent) &&
            !isStandalone;

        setShowIosInstructions(isIos);

        const handleBeforeInstallPrompt = (event) => {
            event.preventDefault();
            setInstallPrompt(event);
        };

        const handleAppInstalled = () => {
            setInstalled(true);
            setInstallPrompt(null);
        };

        window.addEventListener(
            "beforeinstallprompt",
            handleBeforeInstallPrompt
        );
        window.addEventListener("appinstalled", handleAppInstalled);

        return () => {
            window.removeEventListener(
                "beforeinstallprompt",
                handleBeforeInstallPrompt
            );
            window.removeEventListener("appinstalled", handleAppInstalled);
        };
    }, []);

    const handleInstall = async () => {
        if (!installPrompt) return;

        try {
            await installPrompt.prompt();
            const choice = await installPrompt.userChoice;

            if (choice?.outcome === "accepted") {
                setInstalled(true);
            }
        } catch (error) {
            console.warn("Could not start PWA installation:", error);
        } finally {
            setInstallPrompt(null);
        }
    };

    if (installed) {
        return (
            <span className="px-2 text-xs text-lime-300" role="status">
                App installed
            </span>
        );
    }

    if (installPrompt) {
        return (
            <button
                type="button"
                onClick={() => void handleInstall()}
                className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-white/10 px-3 py-2 text-xs text-zinc-300 hover:bg-white/5"
            >
                <Download size={14} aria-hidden="true" />
                Install app
            </button>
        );
    }

    if (showIosInstructions) {
        return (
            <p className="text-xs text-zinc-400" role="status">
                Install: Share → Add to Home Screen
            </p>
        );
    }

    return null;
};

export default PwaInstallButton;