import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";

const ChatBox = ({
    messages,
    loading,
    loadError,
    sendError,
    sending,
    sendMessage,
    isLoggedIn,
}) => {
    const [text, setText] = useState("");
    const listRef = useRef(null);

    useEffect(() => {
        if (listRef.current) {
            listRef.current.scrollTop = listRef.current.scrollHeight;
        }
    }, [messages.length]);

    const handleSubmit = async (event) => {
        event.preventDefault();

        const cleanText = text.trim();
        if (!cleanText || cleanText.length > 500 || sending) return;

        const sent = await sendMessage(cleanText);

        if (sent) setText("");
    };

    return (
        <section className="rounded-3xl border border-white/10 bg-[#111612]">
            <div className="border-b border-white/10 px-5 py-4">
                <h2 className="font-semibold text-white">Fan chat</h2>
                <p className="mt-1 text-xs text-zinc-500">
                    Keep it friendly · 5 messages per 10 seconds
                </p>
            </div>

            <div
                ref={listRef}
                role="log"
                aria-label="Fan chat messages"
                aria-live="polite"
                className="max-h-72 min-h-32 space-y-3 overflow-y-auto p-4"
            >
                {loading && (
                    <p className="text-sm text-zinc-400" role="status">
                        Loading chat…
                    </p>
                )}

                {!loading && messages.length === 0 && (
                    <p className="text-sm text-zinc-500">
                        No messages yet. Start the conversation.
                    </p>
                )}

                {messages.map((message) => (
                    <article key={message.id} className="text-sm">
                        <div className="flex items-baseline justify-between gap-2">
                            <p className="truncate font-semibold text-lime-300">
                                {message.name}
                            </p>

                            <time className="shrink-0 text-[10px] text-zinc-600">
                                {message.createdAt
                                    ? new Date(message.createdAt).toLocaleTimeString(
                                          [],
                                          {
                                              hour: "2-digit",
                                              minute: "2-digit",
                                          }
                                      )
                                    : ""}
                            </time>
                        </div>

                        <p className="mt-1 break-words leading-5 text-zinc-300">
                            {message.text}
                        </p>
                    </article>
                ))}
            </div>

            {loadError && (
                <p className="px-4 text-sm text-red-300" role="alert">
                    {loadError}
                </p>
            )}

            {sendError && (
                <p className="px-4 text-sm text-red-300" role="alert">
                    {sendError}
                </p>
            )}

            {isLoggedIn ? (
                <form
                    onSubmit={handleSubmit}
                    className="flex gap-2 border-t border-white/10 p-4"
                >
                    <label htmlFor="chat-message" className="sr-only">
                        Chat message
                    </label>

                    <input
                        id="chat-message"
                        value={text}
                        onChange={(event) => setText(event.target.value)}
                        maxLength={500}
                        placeholder="Say something about the match…"
                        className="min-w-0 flex-1 rounded-xl border border-white/10 bg-black/20 px-3 py-2.5 text-sm text-white placeholder:text-zinc-600"
                    />

                    <button
                        type="submit"
                        disabled={sending || !text.trim()}
                        className="rounded-xl bg-lime-300 px-4 py-2 text-sm font-semibold text-black hover:bg-lime-200 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                        {sending ? "Sending…" : "Send"}
                    </button>
                </form>
            ) : (
                <div className="border-t border-white/10 p-4 text-sm text-zinc-400">
                    <Link
                        to="/login"
                        className="font-medium text-lime-300 hover:text-lime-200"
                    >
                        Log in
                    </Link>{" "}
                    to join the chat.
                </div>
            )}
        </section>
    );
};

export default ChatBox;