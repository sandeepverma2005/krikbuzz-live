import { Link, useParams } from "react-router-dom";
import { ArrowLeft, RefreshCw } from "lucide-react";
import { useEffect } from "react";

import useAuth from "../hooks/useAuth.js";
import useMatch from "../hooks/useMatch.js";
import useChat from "../hooks/useChat.js";
import usePrediction from "../hooks/usePrediction.js";

import Loader from "../components/common/Loader.jsx";
import ErrorState from "../components/common/ErrorState.jsx";
import PwaInstallButton from "../components/common/PwaInstallButton.jsx";
import Scoreboard from "../components/match/Scoreboard.jsx";
import WicketAlerts from "../components/match/WicketAlerts.jsx";
import BallFeed from "../components/match/BallFeed.jsx";
import PredictionPanel from "../components/match/PredictionPanel.jsx";
import Leaderboard from "../components/match/Leaderboard.jsx";
import ChatBox from "../components/chat/ChatBox.jsx";
import AskMatch from "../components/ai/AskMatch.jsx";

const MatchCenter = () => {
    const { id } = useParams();
    const { user, isLoggedIn } = useAuth();

    const chat = useChat(id);
    const liveMatch = useMatch(id, { onChat: chat.receiveMessage });

    const lastBall = liveMatch.balls[liveMatch.balls.length - 1];

    const prediction = usePrediction(
        id,
        user?.id,
        liveMatch.match,
        lastBall
    );

    // Refresh chat history after reconnect so messages sent while offline appear.
    useEffect(() => {
        if (liveMatch.connectionStatus === "live") {
            void chat.refreshMessages();
        }
    }, [liveMatch.connectionStatus, chat.refreshMessages]);

    if (liveMatch.loading) {
        return <Loader label="Loading live match centre…" />;
    }

    if (liveMatch.error || !liveMatch.match) {
        return (
            <main className="mx-auto max-w-4xl px-4 py-8">
                <ErrorState
                    message={liveMatch.error || "Match not found"}
                    onRetry={liveMatch.retry}
                />
            </main>
        );
    }

    return (
        <main className="mx-auto min-h-[calc(100vh-73px)] max-w-7xl px-4 py-6 sm:px-6 sm:py-8">
            <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
                <Link
                    to="/"
                    className="inline-flex items-center gap-2 text-sm text-zinc-400 hover:text-white"
                >
                    <ArrowLeft size={16} aria-hidden="true" />
                    All matches
                </Link>

                <div className="flex items-center gap-2">
                    <PwaInstallButton />

                    <button
                        type="button"
                        onClick={liveMatch.retry}
                        className="inline-flex items-center gap-2 rounded-lg border border-white/10 px-3 py-2 text-xs text-zinc-300 hover:bg-white/5"
                    >
                        <RefreshCw size={14} aria-hidden="true" />
                        Refresh match
                    </button>
                </div>
            </div>

            <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1.6fr)_minmax(320px,0.8fr)]">
                <div className="space-y-5">
                    <Scoreboard
                        match={liveMatch.match}
                        connectionStatus={liveMatch.connectionStatus}
                        isOfflineSnapshot={liveMatch.isOfflineSnapshot}
                    />

                    <WicketAlerts isLoggedIn={isLoggedIn} />

                    <BallFeed balls={liveMatch.balls} />
                </div>

                <aside className="space-y-5" aria-label="Match interaction">
                    <AskMatch matchId={id} />

                    <PredictionPanel
                        match={liveMatch.match}
                        isLoggedIn={isLoggedIn}
                        prediction={prediction}
                    />

                    <Leaderboard
                        entries={prediction.leaderboard}
                        loading={prediction.leaderboardLoading}
                        error={prediction.leaderboardError}
                        currentUserId={user?.id}
                    />

                    <ChatBox
                        messages={chat.messages}
                        loading={chat.loading}
                        loadError={chat.loadError}
                        sendError={chat.sendError}
                        sending={chat.sending}
                        sendMessage={chat.sendMessage}
                        isLoggedIn={isLoggedIn}
                    />
                </aside>
            </div>
        </main>
    );
};

export default MatchCenter;
