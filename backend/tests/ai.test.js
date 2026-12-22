import { describe, expect, it } from "vitest";

import { parseCommentaryResponse } from "../src/services/commentary.service.js";
import { parseAskIntent } from "../src/services/askMatch.service.js";
import { parseGeneratedSummary } from "../src/services/summary.service.js";

describe("AI response validation", () => {
    it("accepts commentary based on ball data", () => {
        const facts = {
            innings: 1,
            over: 2,
            ballInOver: 1,
            batterRuns: 4,
            extraRuns: 0,
            totalRuns: 4,
        };

        const response = JSON.stringify({
            commentary: "Virat Kohli drives for 4 runs.",
        });

        expect(parseCommentaryResponse(response, facts)).toBe(
            "Virat Kohli drives for 4 runs."
        );
    });

    it("rejects commentary with an unsupported number", () => {
        const facts = {
            innings: 1,
            over: 2,
            ballInOver: 1,
            batterRuns: 4,
            extraRuns: 0,
            totalRuns: 4,
        };

        const response = JSON.stringify({
            commentary: "Virat Kohli scores 99 runs.",
        });

        expect(() => parseCommentaryResponse(response, facts)).toThrow();
    });

    it("accepts a supported Ask Match intent", () => {
        expect(parseAskIntent('{"intent":"top_scorer"}')).toBe("top_scorer");
    });

    it("rejects an unknown Ask Match intent", () => {
        expect(() => parseAskIntent('{"intent":"match_winner"}')).toThrow();
    });

    it("requires exactly three innings highlights", () => {
        const facts = {
            finalScore: { runs: 50, wickets: 2, overs: "6.0" },
            topScorers: [{ name: "Virat Kohli", runs: 30 }],
            highestScoringOvers: [{ over: 4, runs: 12 }],
            boundaryCount: 5,
            wicketCount: 2,
        };

        const validResponse = JSON.stringify({
            summary: "India finished on 50/2 after 6.0 overs.",
            highlights: [
                "Virat Kohli scored 30 runs.",
                "Over 4 produced 12 runs.",
                "The innings included 5 boundaries.",
            ],
        });

        expect(parseGeneratedSummary(validResponse, facts).highlights).toHaveLength(3);

        const invalidResponse = JSON.stringify({
            summary: "India finished on 50/2.",
            highlights: ["One highlight only."],
        });

        expect(() =>
            parseGeneratedSummary(invalidResponse, facts)
        ).toThrow();
    });

    it("rejects a summary number absent from stored facts", () => {
        const facts = {
            finalScore: { runs: 50, wickets: 2, overs: "6.0" },
        };

        const response = JSON.stringify({
            summary: "India finished on 999 runs.",
            highlights: ["A.", "B.", "C."],
        });

        expect(() => parseGeneratedSummary(response, facts)).toThrow();
    });
});