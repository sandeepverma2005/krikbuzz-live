import { useCallback, useEffect, useRef, useState } from "react";

import {
    fetchMatchBalls,
    fetchMatches,
} from "../services/match.service.js";

import { getErrorMessage } from "../services/api.js";
import useSocket from "./useSocket.js";

const formatOvers = (legalBalls = 0) => {
    const balls = Math.max(0, Number(legalBalls) || 0);
    return `${Math.floor(balls / 6)}.${balls % 6}`;
};

const useMatch = (matchId, { onChat } = {}) => {
    const [match, setMatch] = useState(null);
    const [balls, setBalls] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const [ready, setReady] = useState(false);
    const [retryCount, setRetryCount] = useState(0);

    const matchRef = useRef(null);
    const lastSeqRef = useRef(0);
    const pendingBallsRef = useRef(new Map());
    const recoveringRef = useRef(false);
    const currentMatchIdRef = useRef(matchId);
    const chatHandlerRef = useRef(onChat);

    currentMatchIdRef.current = matchId;
    chatHandlerRef.current = onChat;

    const retry = useCallback(() => {
        setRetryCount((count) => count + 1);
    }, []);

    const applyContiguousBall = useCallback((ball) => {
        const seq = Number(ball.seq);

        if (seq !== lastSeqRef.current + 1) return;

        lastSeqRef.current = seq;

        setBalls((currentBalls) => {
            const updated = currentBalls.filter(
                (item) => Number(item.seq) !== seq
            );

            updated.push(ball);
            updated.sort((a, b) => Number(a.seq) - Number(b.seq));

            return updated.slice(-30);
        });

        const currentMatch = matchRef.current;
        if (!currentMatch) return;

        const ballInnings = Number(ball.innings);
        const currentInnings = Number(currentMatch.innings) || 1;

        // Ignore an old-innings delivery if a newer innings is already shown.
        if (ballInnings < currentInnings) {
            const updatedMatch = { ...currentMatch, lastSeq: seq };
            matchRef.current = updatedMatch;
            setMatch(updatedMatch);
            return;
        }

        const previousInnings = [...(currentMatch.previousInnings || [])];

        if (
            ballInnings > currentInnings &&
            !previousInnings.some(
                (innings) => innings.innings === currentInnings
            )
        ) {
            previousInnings.push({
                innings: currentInnings,
                battingTeam:
                    currentMatch.battingTeam?.name || "Batting team",
                runs: Number(currentMatch.score?.runs) || 0,
                wickets: Number(currentMatch.score?.wickets) || 0,
                overs: currentMatch.score?.overs || "0.0",
            });
        }

        const isNewInnings = ballInnings > currentInnings;
        const oldScore = isNewInnings
            ? { runs: 0, wickets: 0, legalBalls: 0 }
            : currentMatch.score || {};

        const runs =
            (Number(oldScore.runs) || 0) + (Number(ball.totalRuns) || 0);

        const wickets =
            (Number(oldScore.wickets) || 0) + (ball.isWicket ? 1 : 0);

        const legalBalls =
            (Number(oldScore.legalBalls) || 0) + (ball.isLegal ? 1 : 0);

        const score = {
            runs,
            wickets,
            legalBalls,
            overs: formatOvers(legalBalls),
            runRate:
                legalBalls === 0
                    ? 0
                    : Number(((runs * 6) / legalBalls).toFixed(2)),
        };

        const battingTeam = (currentMatch.teams || []).find(
            (team) => team.name === ball.battingTeam
        );

        const bowlingTeam = (currentMatch.teams || []).find(
            (team) => team.name === ball.bowlingTeam
        );

        const maxOvers = Number(currentMatch.maxOvers) || 20;
        const maxWickets = Number(currentMatch.maxWickets) || 10;
        const inningsIsComplete =
            legalBalls >= maxOvers * 6 || wickets >= maxWickets;

        const updatedMatch = {
            ...currentMatch,
            innings: ballInnings,
            score,
            lastSeq: seq,
            previousInnings,
            battingTeam: battingTeam || currentMatch.battingTeam,
            bowlingTeam: bowlingTeam || currentMatch.bowlingTeam,
            predictionWindow: inningsIsComplete
                ? { innings: ballInnings + 1, over: 1 }
                : {
                      innings: ballInnings,
                      over: (Number(ball.over) || 1) + 1,
                  },
        };

        matchRef.current = updatedMatch;
        setMatch(updatedMatch);
    }, []);

    const drainPendingBalls = useCallback(() => {
        while (true) {
            const nextSeq = lastSeqRef.current + 1;
            const nextBall = pendingBallsRef.current.get(nextSeq);

            if (!nextBall) return;

            pendingBallsRef.current.delete(nextSeq);
            applyContiguousBall(nextBall);
        }
    }, [applyContiguousBall]);

    const recoverMissingBalls = useCallback(async () => {
        if (recoveringRef.current) return;

        const requestedMatchId = matchId;
        recoveringRef.current = true;

        try {
            for (let attempt = 0; attempt < 3; attempt += 1) {
                const previousSeq = lastSeqRef.current;

                const missingBalls = await fetchMatchBalls(
                    requestedMatchId,
                    lastSeqRef.current
                );

                if (currentMatchIdRef.current !== requestedMatchId) return;

                for (const ball of missingBalls) {
                    const seq = Number(ball.seq);

                    if (seq > lastSeqRef.current) {
                        pendingBallsRef.current.set(seq, ball);
                    }
                }

                drainPendingBalls();

                if (lastSeqRef.current === previousSeq) break;
                if (pendingBallsRef.current.size === 0) break;
            }
        } catch (requestError) {
            console.warn(
                "Could not replay missing balls:",
                requestError.message
            );
        } finally {
            recoveringRef.current = false;
        }
    }, [matchId, drainPendingBalls]);

    const handleBall = useCallback(
        (ball) => {
            const seq = Number(ball?.seq);

            if (!Number.isSafeInteger(seq) || seq <= lastSeqRef.current) {
                return;
            }

            pendingBallsRef.current.set(seq, ball);
            drainPendingBalls();

            if (pendingBallsRef.current.size > 0) {
                void recoverMissingBalls();
            }
        },
        [drainPendingBalls, recoverMissingBalls]
    );

    const handleCommentary = useCallback((update) => {
        setBalls((currentBalls) =>
            currentBalls.map((ball) =>
                Number(ball.seq) === Number(update.seq)
                    ? {
                          ...ball,
                          commentary: update.commentary,
                          commentaryStatus: update.source,
                      }
                    : ball
            )
        );
    }, []);

    const handleChat = useCallback((message) => {
        chatHandlerRef.current?.(message);
    }, []);

    const getLastSeq = useCallback(() => lastSeqRef.current, []);

    const connectionStatus = useSocket({
        matchId,
        enabled: ready,
        getLastSeq,
        onBall: handleBall,
        onCommentary: handleCommentary,
        onChat: handleChat,
    });

    useEffect(() => {
        const controller = new AbortController();
        let active = true;

        matchRef.current = null;
        lastSeqRef.current = 0;
        pendingBallsRef.current.clear();

        setMatch(null);
        setBalls([]);
        setError("");
        setReady(false);
        setLoading(true);

        const loadMatch = async () => {
            try {
                const matches = await fetchMatches(controller.signal);
                const foundMatch = matches.find(
                    (item) => item.id === matchId
                );

                if (!foundMatch) {
                    throw new Error("Match not found");
                }

                if (!active) return;

                const startingSeq = Number(foundMatch.lastSeq) || 0;

                matchRef.current = foundMatch;
                lastSeqRef.current = startingSeq;
                setMatch(foundMatch);

                let initialBalls = [];

                try {
                    initialBalls = await fetchMatchBalls(
                        matchId,
                        Math.max(0, startingSeq - 20),
                        controller.signal
                    );
                } catch (historyError) {
                    console.warn(
                        "Could not load initial ball history:",
                        historyError.message
                    );
                    // WebSocket replay will still catch up from startingSeq.
                }

                if (!active) return;

                setBalls(initialBalls.slice(-30));

                for (const ball of initialBalls) {
                    if (Number(ball.seq) > lastSeqRef.current) {
                        pendingBallsRef.current.set(Number(ball.seq), ball);
                    }
                }

                drainPendingBalls();
                setReady(true);
            } catch (requestError) {
                if (active) {
                    setError(
                        getErrorMessage(
                            requestError,
                            "Could not load this match"
                        )
                    );
                }
            } finally {
                if (active) setLoading(false);
            }
        };

        void loadMatch();

        return () => {
            active = false;
            controller.abort();
        };
    }, [matchId, retryCount, drainPendingBalls]);

    return {
        match,
        balls,
        loading,
        error,
        connectionStatus,
        lastSeq: lastSeqRef.current,
        retry,
    };
};

export default useMatch;