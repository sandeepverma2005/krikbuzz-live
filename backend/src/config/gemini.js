import { ApiError } from "../utils/ApiError.js";

export const generateGeminiJson = async ({
    systemInstruction,
    userContent,
    maxOutputTokens = 64,
    temperature = 0,
    safetyResponse = null,
}) => {
    const apiKey = process.env.GEMINI_API_KEY?.trim();

    if (!apiKey) {
        throw new ApiError(503, "Gemini API key is not configured");
    }

    const model =
        process.env.GEMINI_MODEL || "gemini-3.5-flash-lite";

    const configuredTimeout = Number(process.env.GEMINI_TIMEOUT_MS);
    const timeoutMs =
        Number.isFinite(configuredTimeout) && configuredTimeout > 0
            ? Math.min(configuredTimeout, 30000)
            : 10000;

    const requestedTokens = Number(maxOutputTokens);
    const safeMaxOutputTokens =
        Number.isInteger(requestedTokens) && requestedTokens >= 16
            ? Math.min(requestedTokens, 1024)
            : 64;

    const requestedTemperature = Number(temperature);
    const safeTemperature = Number.isFinite(requestedTemperature)
        ? Math.min(Math.max(requestedTemperature, 0), 1)
        : 0;

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), timeoutMs);

    try {
        const response = await fetch(
            `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,
            {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                    "x-goog-api-key": apiKey,
                },
                body: JSON.stringify({
                    systemInstruction: {
                        parts: [{ text: systemInstruction }],
                    },
                    contents: [
                        {
                            role: "user",
                            parts: [{ text: userContent }],
                        },
                    ],
                    generationConfig: {
                        temperature: safeTemperature,
                        maxOutputTokens: safeMaxOutputTokens,
                        responseMimeType: "application/json",
                    },
                }),
                signal: controller.signal,
            }
        );

        const data = await response.json().catch(() => null);

        if (!response.ok) {
            console.error("Gemini API returned status:", response.status);
            throw new ApiError(503, "Gemini service is temporarily unavailable");
        }

        const wasBlocked =
            Boolean(data?.promptFeedback?.blockReason) ||
            data?.candidates?.[0]?.finishReason === "SAFETY";

        if (wasBlocked) {
            if (typeof safetyResponse === "string") {
                return safetyResponse;
            }

            throw new ApiError(503, "Gemini blocked the request");
        }

        const text = data?.candidates?.[0]?.content?.parts
            ?.map((part) => part.text || "")
            .join("")
            .trim();

        if (!text) {
            throw new ApiError(503, "Gemini returned an empty response");
        }

        return text;
    } catch (error) {
        if (error instanceof ApiError) {
            throw error;
        }

        console.error("Gemini request failed:", error.name);

        throw new ApiError(
            503,
            "Gemini service is temporarily unavailable"
        );
    } finally {
        clearTimeout(timeout);
    }
};