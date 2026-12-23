import { useState } from "react";

import { askMatchQuestion } from "../../services/match.service.js";
import { getErrorMessage } from "../../services/api.js";

const QUICK_QUESTIONS = [
    "What is the current score?",
    "Who is the top scorer?",
    "Who has taken the most wickets?",
];

const AskMatch = ({ matchId }) => {
    const [question, setQuestion] = useState("");
    const [turns, setTurns] = useState([]);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState("");

    const askQuestion = async (value) => {
        const cleanQuestion = value.trim();

        if (cleanQuestion.length < 2 || cleanQuestion.length > 300 || loading) {
            return;
        }

        setLoading(true);
        setError("");
        setQuestion("");

        try {
            const response = await askMatchQuestion(matchId, cleanQuestion);

            setTurns((current) =>
                [...current, { question: cleanQuestion, answer: response.answer }].slice(
                    -6
                )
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

    return (
        <section className="rounded-3xl border border-white/10 bg-[#111612]">
            <div className="border-b border-white/10 px-5 py-4">
                <h2 className="font-semibold text-white">Ask the match</h2>
                <p className="mt-1 text-xs text-zinc-500">
                    Answers are based on stored match data.
                </p>
            </div>

            <div className="space-y-3 p-4">
                {turns.map((turn, index) => (
                    <article
                        key={`${turn.question}-${index}`}
                        className="space-y-2"
                    >
                        <p className="rounded-2xl bg-lime-300/10 p-3 text-sm text-lime-100">
                            {turn.question}
                        </p>

                        <p className="rounded-2xl bg-white/[0.04] p-3 text-sm leading-6 text-zinc-300">
                            {turn.answer}
                        </p>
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

                <form onSubmit={handleSubmit} className="flex gap-2 pt-2">
                    <label htmlFor="ask-match-question" className="sr-only">
                        Ask a question about the match
                    </label>

                    <input
                        id="ask-match-question"
                        value={question}
                        onChange={(event) => setQuestion(event.target.value)}
                        maxLength={300}
                        placeholder="Ask about the match…"
                        className="min-w-0 flex-1 rounded-xl border border-white/10 bg-black/20 px-3 py-2.5 text-sm text-white placeholder:text-zinc-600"
                    />

                    <button
                        type="submit"
                        disabled={loading || question.trim().length < 2}
                        className="rounded-xl bg-lime-300 px-4 py-2 text-sm font-semibold text-black hover:bg-lime-200 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                        Ask
                    </button>
                </form>
            </div>
        </section>
    );
};

export default AskMatch;