const ErrorState = ({ message, onRetry }) => {
    return (
        <div
            className="rounded-2xl border border-red-900/70 bg-red-950/30 p-6"
            role="alert"
        >
            <h2 className="font-semibold text-red-300">
                Could not load the data
            </h2>

            <p className="mt-2 text-sm text-red-200/80">
                {message}
            </p>

            {onRetry && (
                <button
                    type="button"
                    onClick={onRetry}
                    className="mt-4 rounded-lg bg-red-900 px-4 py-2 text-sm font-medium text-white hover:bg-red-800"
                >
                    Try again
                </button>
            )}
        </div>
    );
};

export default ErrorState;