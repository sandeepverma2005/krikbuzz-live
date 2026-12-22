import { describe, expect, it } from "vitest";
import { parseModerationResponse } from "../src/services/moderation.service.js";

describe("chat moderation response", () => {
    it("accepts a valid allowed response", () => {
        expect(parseModerationResponse('{"allowed":true}')).toBe(true);
    });

    it("recognizes a blocked response", () => {
        expect(parseModerationResponse('{"allowed":false}')).toBe(false);
    });

    it("rejects malformed AI output", () => {
        expect(() => parseModerationResponse("not-json")).toThrow();
    });

    it("rejects a response without an allowed boolean", () => {
        expect(() => parseModerationResponse('{"reason":"unknown"}')).toThrow();
    });
});