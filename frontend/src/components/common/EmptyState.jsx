const EmptyState = ({ title, message }) => {
    return (
        <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-8 text-center">
            <p className="font-semibold text-white">{title}</p>
            <p className="mt-2 text-sm text-zinc-400">{message}</p>
        </div>
    );
};

export default EmptyState;