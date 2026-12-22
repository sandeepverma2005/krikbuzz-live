const matchQueues = new Map();

export const withMatchLock = async (matchId, task) => {
    const key = String(matchId);
    const previousTask = matchQueues.get(key) || Promise.resolve();

    let release;
    const currentTask = new Promise((resolve) => {
        release = resolve;
    });

    const queuedTask = previousTask.then(() => currentTask);
    matchQueues.set(key, queuedTask);

    await previousTask;

    try {
        return await task();
    } finally {
        release();

        if (matchQueues.get(key) === queuedTask) {
            matchQueues.delete(key);
        }
    }
};