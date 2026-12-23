const API_BASE_URL =
    import.meta.env.VITE_API_BASE_URL || "http://localhost:8000/api";

export const buildMatchSocketUrl = (matchId, since = 0) => {
    const configuredUrl = import.meta.env.VITE_WS_URL?.trim();

    let url;

    if (configuredUrl) {
        url = new URL(configuredUrl);
    } else {
        url = new URL(API_BASE_URL, window.location.origin);
        url.pathname = "/ws";
        url.search = "";
    }

    if (url.protocol === "http:") url.protocol = "ws:";
    if (url.protocol === "https:") url.protocol = "wss:";

    url.searchParams.set("matchId", matchId);
    url.searchParams.set("since", String(since));

    return url.toString();
};