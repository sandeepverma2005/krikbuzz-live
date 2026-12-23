const Loader = ({ label = "Loading..." }) => {
    return (
        <div
            className="flex min-h-40 items-center justify-center gap-3 text-sm text-zinc-400"
            role="status"
            aria-live="polite"
        >
            <span
                className="h-5 w-5 animate-spin rounded-full border-2 border-zinc-600 border-t-lime-400"
                aria-hidden="true"
            />
            <span>{label}</span>
        </div>
    );
};

export default Loader;