import { describe, expect, it } from "vitest";
import { addDays, isoWeekday, weekDates, weekNumber, weekStart, formatWeekRange } from "@/domain/weeks";

describe("weeks (AC-21, AC-45)", () => {
  it("knows ISO weekdays", () => {
    expect(isoWeekday("2026-12-14")).toBe(1); // Monday
    expect(isoWeekday("2026-12-17")).toBe(4);
    expect(isoWeekday("2026-12-20")).toBe(7);
  });

  it.each([
    [1, "2026-12-14"], [2, "2026-12-15"], [3, "2026-12-16"], [4, "2026-12-17"],
    [5, "2026-12-11"], [6, "2026-12-12"], [7, "2026-12-13"],
  ])("week containing Thu 2026-12-17 starting on weekday %d begins %s", (firstDay, expected) => {
    expect(weekStart("2026-12-17", firstDay)).toBe(expected);
  });

  it("gives 7 consecutive dates", () => {
    expect(weekDates("2026-12-28")).toEqual([
      "2026-12-28", "2026-12-29", "2026-12-30", "2026-12-31", "2027-01-01", "2027-01-02", "2027-01-03",
    ]);
  });

  it("adds days across months, years and DST", () => {
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(addDays("2026-03-28", 2)).toBe("2026-03-30");
    expect(addDays("2026-03-01", -1)).toBe("2026-02-28");
  });

  it("regroups the same dates when the first day changes (AC-45)", () => {
    const dinnerDates = ["2026-12-14", "2026-12-17", "2026-12-20"];
    const mondayWeeks = new Set(dinnerDates.map((d) => weekStart(d, 1)));
    const sundayWeeks = dinnerDates.map((d) => weekStart(d, 7));
    expect([...mondayWeeks]).toEqual(["2026-12-14"]);
    expect(sundayWeeks).toEqual(["2026-12-13", "2026-12-13", "2026-12-20"]);
  });

  it("numbers weeks (ISO week of the week's middle)", () => {
    expect(weekNumber("2026-12-14")).toBe(51);
    expect(weekNumber("2026-12-28")).toBe(53);
    expect(weekNumber("2027-01-04")).toBe(1);
  });

  it("formats a week range in Danish", () => {
    expect(formatWeekRange("2026-12-14")).toBe("14. – 20. december");
    expect(formatWeekRange("2026-12-28")).toBe("28. december – 3. januar");
  });
});
