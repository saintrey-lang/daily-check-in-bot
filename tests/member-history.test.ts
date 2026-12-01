import { describe, expect, it } from "vitest";
import { reconstructMemberCounts, reportingDates } from "../lib/community/member-history";

describe("member log reconstruction", () => {
  it("undoes later joins and restores later departures without counting events on the reporting date", () => {
    const events = [
      { date: "2026-11-12", kind: "join" as const },
      { date: "2026-11-12", kind: "join" as const },
      { date: "2026-11-12", kind: "leave" as const },
      { date: "2026-11-11", kind: "join" as const },
      { date: "2026-11-09", kind: "leave" as const },
    ];
    expect(reconstructMemberCounts(100, ["2026-11-08", "2026-11-11", "2026-11-11"], events))
      .toEqual([{ date: "2026-11-11", members: 99 }, { date: "2026-11-08", members: 99 }]);
  });

  it("selects Wednesday and Sunday closes before the current reporting day", () => {
    expect(reportingDates("2026-11-07", "2026-11-12"))
      .toEqual(["2026-11-08", "2026-11-11"]);
  });
});
