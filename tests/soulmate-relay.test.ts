import { afterEach, describe, expect, it, vi } from "vitest";
import { readSoulmateBannerToken, soulmateBannerToken } from "@/lib/soulmate/relay-token";

const previous = process.env.COMMUNITY_GAME_RELAY_SECRET;
afterEach(() => {
  vi.useRealTimers();
  if (previous === undefined) delete process.env.COMMUNITY_GAME_RELAY_SECRET;
  else process.env.COMMUNITY_GAME_RELAY_SECRET = previous;
});

describe("soulmate banner relay token", () => {
  it("accepts only the signed Discord identity for two minutes", () => {
    process.env.COMMUNITY_GAME_RELAY_SECRET = "test-secret-that-is-long-enough-for-the-relay";
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-17T00:00:00Z"));
    const player = { id: "1293483684888055840", name: "Saintyy", avatar: null };
    const token = soulmateBannerToken(player);
    expect(readSoulmateBannerToken(token)).toEqual(player);
    expect(readSoulmateBannerToken(`${token}x`)).toBeNull();
    vi.advanceTimersByTime(2 * 60_000 + 1);
    expect(readSoulmateBannerToken(token)).toBeNull();
  });
});
