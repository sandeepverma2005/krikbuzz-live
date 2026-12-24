import { useEffect, useRef, useState } from "react";
import { Mic, MicOff, Volume2, VolumeX } from "lucide-react";

import { askMatchQuestion } from "../../services/match.service.js";
import { getErrorMessage } from "../../services/api.js";

const QUICK_QUESTIONS = [
    "What is the current score?",
    "Who is the top scorer?",
    "Who has taken the most wickets?",
];

const getSpeechRecognitionConstructor = () => {
    if (typeof window === "undefined") return null;

    return (
        window.SpeechRecognition ||
        window.webkitSpeechRecognition ||
        null
    );
};

const AskMatch = ({ matchId }) => {
    const [question, setQuestion] = useState("");
    const [turns, setTurns] = useState([]);
    const [loading, setLoading] = useState(false);
    const [listening, setListening] = useState(false);
    const [speakingTurnId, setSpeakingTurnId] = useState(null);
    const [error, setError] = useState("");
    const [speechError, setSpeechError] = useState("");

    const recognitionRef = useRef(null);
    const utteranceRef = useRef(null);
    const nextTurnIdRef = useRef(0);

    const SpeechRecognition = getSpeechRecognitionConstructor();
    const speechRecognitionSupported = Boolean(SpeechRecognition);
    const speechSynthesisSupported =
        typeof window !== "undefined" &&
        "speechSynthesis" in window &&
        "SpeechSynthesisUtterance" in window;

    useEffect(() => {
        return () => {
            const recognition = recognitionRef.current;

            if (recognition) {
                recognition.onresult = null;
                recognition.onerror = null;
                recognition.onend = null;

                try {
                    recognition.stop();
                } catch {
                    // The browser may already have stopped recognition.
                }
            }

            if ("speechSynthesis" in window) {
                window.speechSynthesis.cancel();
            }
        };
    }, []);

    const stopListening = (ignoreLateResults = false) => {
        const recognition = recognitionRef.current;

        if (!recognition) {
            setListening(false);
            return;
        }

        if (ignoreLateResults) {
            recognition.onresult = null;
        }

        try {
            recognition.stop();
        } catch {
            recognitionRef.current = null;
        }

        setListening(false);
    };

    const startListening = () => {
        if (loading) return;

        const Recognition = getSpeechRecognitionConstructor();

        if (!Recognition) {
            setSpeechError("Voice input is not supported in this browser.");
            return;
        }

        setError("");
        setSpeechError("");
        setQuestion("");

        try {
            const recognition = new Recognition();

            recognition.lang = "en-IN";
            recognition.interimResults = true;
            recognition.continuous = false;
            recognition.maxAlternatives = 1;

            recognition.onresult = (event) => {
                const transcript = Array.from(event.results)
                    .map((result) => result[0]?.transcript || "")
                    .join(" ")
                    .trim()
                    .slice(0, 300);

                if (transcript) {
                    setQuestion(transcript);
                }
            };

            recognition.onerror = (event) => {
                console.log("Speech error:", event.error);

                if (recognitionRef.current === recognition) {
                    recognitionRef.current = null;
                }

                setListening(false);

                const messages = {
                    "not-allowed":
                        "Microphone access is blocked. Allow it in your browser settings and try again.",
                    "service-not-allowed":
                        "Voice input is not allowed by this browser.",
                    "no-speech":
                        "I did not catch that. Try again or type your question.",
                    "audio-capture":
                        "No microphone was detected. Check your microphone and try again.",
                    network:
                        "Voice recognition needs a network connection in this browser. You can type your question instead.",
                };

                if (event.error !== "aborted") {
                    setSpeechError(
                        messages[event.error] ||
                            "Voice input failed. Try again or type your question."
                    );
                }
            };

            recognition.onend = () => {
                if (recognitionRef.current === recognition) {
                    recognitionRef.current = null;
                }

                setListening(false);
            };

            recognitionRef.current = recognition;
            recognition.start();
            setListening(true);
        } catch {
            recognitionRef.current = null;
            setListening(false);
            setSpeechError(
                "Could not start voice input. Check microphone permission and try again."
            );
        }
    };

    const askQuestion = async (value) => {
        const cleanQuestion = value.trim();

        if (loading) return;

        if (cleanQuestion.length < 2 || cleanQuestion.length > 300) {
            setError("Your question must be between 2 and 300 characters.");
            return;
        }

        stopListening(true);

        if (speechSynthesisSupported) {
            window.speechSynthesis.cancel();
            utteranceRef.current = null;
            setSpeakingTurnId(null);
        }

        setLoading(true);
        setError("");
        setSpeechError("");
        setQuestion("");

        try {
            const response = await askMatchQuestion(matchId, cleanQuestion);

            if (typeof response?.answer !== "string" || !response.answer.trim()) {
                throw new Error("The match service returned an empty answer.");
            }

            const turnId = ++nextTurnIdRef.current;

            setTurns((current) =>
                [
                    ...current,
                    {
                        id: turnId,
                        question: cleanQuestion,
                        answer: response.answer,
                    },
                ].slice(-6)
            );
        } catch (requestError) {
            setQuestion(cleanQuestion);
            setError(
                getErrorMessage(requestError, "Could not answer that question")
            );
        } finally {
            setLoading(false);
        }
    };

    const handleSubmit = (event) => {
        event.preventDefault();
        void askQuestion(question);
    };

    const toggleReadAloud = (turn) => {
        if (!speechSynthesisSupported) {
            setSpeechError("Spoken answers are not supported in this browser.");
            return;
        }

        if (speakingTurnId === turn.id) {
            window.speechSynthesis.cancel();
            utteranceRef.current = null;
            setSpeakingTurnId(null);
            return;
        }

        window.speechSynthesis.cancel();

        const utterance = new window.SpeechSynthesisUtterance(turn.answer);
        utterance.lang = "en-IN";

        utterance.onend = () => {
            if (utteranceRef.current === utterance) {
                utteranceRef.current = null;
                setSpeakingTurnId(null);
            }
        };

        utterance.onerror = (event) => {
            if (utteranceRef.current !== utterance) return;

            utteranceRef.current = null;
            setSpeakingTurnId(null);

            if (event.error !== "canceled" && event.error !== "interrupted") {
                setSpeechError("Could not read the answer aloud.");
            }
        };

        utteranceRef.current = utterance;
        setSpeechError("");
        setSpeakingTurnId(turn.id);
        window.speechSynthesis.speak(utterance);
    };

    return (
        <section className="rounded-3xl border border-white/10 bg-[#111612]">
            <div className="border-b border-white/10 px-5 py-4">
                <h2 className="font-semibold text-white">Ask the match</h2>
                <p className="mt-1 text-xs text-zinc-500">
                    Answers use stored match data. You can type or speak your
                    question.
                </p>
            </div>

            <div className="space-y-3 p-4">
                {turns.map((turn) => (
                    <article key={turn.id} className="space-y-2">
                        <p className="rounded-2xl bg-lime-300/10 p-3 text-sm text-lime-100">
                            {turn.question}
                        </p>

                        <div className="flex items-start gap-2">
                            <p className="min-w-0 flex-1 rounded-2xl bg-white/[0.04] p-3 text-sm leading-6 text-zinc-300">
                                {turn.answer}
                            </p>

                            {speechSynthesisSupported && (
                                <button
                                    type="button"
                                    onClick={() => toggleReadAloud(turn)}
                                    className="inline-flex min-h-10 shrink-0 items-center gap-2 rounded-xl border border-white/10 px-3 text-xs text-zinc-300 hover:border-lime-300/40 hover:text-lime-200"
                                    aria-label={
                                        speakingTurnId === turn.id
                                            ? "Stop reading this answer aloud"
                                            : "Read this answer aloud"
                                    }
                                    aria-pressed={speakingTurnId === turn.id}
                                    title={
                                        speakingTurnId === turn.id
                                            ? "Stop reading"
                                            : "Read answer aloud"
                                    }
                                >
                                    {speakingTurnId === turn.id ? (
                                        <VolumeX size={16} aria-hidden="true" />
                                    ) : (
                                        <Volume2 size={16} aria-hidden="true" />
                                    )}
                                    <span>
                                        {speakingTurnId === turn.id
                                            ? "Stop"
                                            : "Listen"}
                                    </span>
                                </button>
                            )}
                        </div>
                    </article>
                ))}

                {turns.length === 0 && (
                    <div className="flex flex-wrap gap-2">
                        {QUICK_QUESTIONS.map((prompt) => (
                            <button
                                key={prompt}
                                type="button"
                                disabled={loading}
                                onClick={() => void askQuestion(prompt)}
                                className="rounded-full border border-white/10 px-3 py-2 text-xs text-zinc-300 hover:border-lime-300/40 hover:text-lime-200 disabled:opacity-50"
                            >
                                {prompt}
                            </button>
                        ))}
                    </div>
                )}

                {loading && (
                    <p className="text-sm text-zinc-400" role="status">
                        Checking match data…
                    </p>
                )}

                {error && (
                    <p className="text-sm text-red-300" role="alert">
                        {error}
                    </p>
                )}

                {speechError && (
                    <p className="text-sm text-red-300" role="alert">
                        {speechError}
                    </p>
                )}

                <form
                    onSubmit={handleSubmit}
                    className="flex flex-col gap-2 pt-2 sm:flex-row"
                >
                    <label htmlFor="ask-match-question" className="sr-only">
                        Ask a question about the match
                    </label>

                    <input
                        id="ask-match-question"
                        value={question}
                        onChange={(event) => setQuestion(event.target.value)}
                        maxLength={300}
                        placeholder="Ask about the match…"
                        className="min-h-11 min-w-0 flex-1 rounded-xl border border-white/10 bg-black/20 px-3 py-2.5 text-sm text-white placeholder:text-zinc-600"
                    />

                    <button
                        type="button"
                        onClick={listening ? () => stopListening() : startListening}
                        disabled={!speechRecognitionSupported || loading}
                        aria-label={
                            listening ? "Stop voice input" : "Start voice input"
                        }
                        aria-pressed={listening}
                        title={
                            speechRecognitionSupported
                                ? listening
                                    ? "Stop voice input"
                                    : "Speak your question"
                                : "Voice input is not supported in this browser"
                        }
                        className={`inline-flex min-h-11 shrink-0 items-center justify-center gap-2 rounded-xl border px-3 text-sm disabled:cursor-not-allowed disabled:opacity-50 ${
                            listening
                                ? "border-red-400/40 bg-red-400/10 text-red-300"
                                : "border-white/10 text-zinc-300 hover:border-lime-300/40 hover:text-lime-200"
                        }`}
                    >
                        {listening ? (
                            <MicOff size={17} aria-hidden="true" />
                        ) : (
                            <Mic size={17} aria-hidden="true" />
                        )}
                        <span>{listening ? "Stop" : "Speak"}</span>
                    </button>

                    <button
                        type="submit"
                        disabled={loading || question.trim().length < 2}
                        className="min-h-11 rounded-xl bg-lime-300 px-4 py-2 text-sm font-semibold text-black hover:bg-lime-200 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                        Ask
                    </button>
                </form>

                <p className="text-xs text-zinc-500" role="status" aria-live="polite">
                    {listening
                        ? "Listening… Speak your question, then review the transcript."
                        : speechRecognitionSupported
                          ? "You can edit the voice transcript before asking."
                          : "Voice input is not available here; you can still type your question."}
                </p>
            </div>
        </section>
    );
};

export default AskMatch;