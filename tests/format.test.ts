import { describe, expect, it } from "vitest";
import { hours, money, percent, rate, wholePercent } from "@/lib/format";

describe("formatters", () => {
  it("formats money and shows a dash for missing prices", () => {
    expect(money(1661.78)).toBe("$1,661.78");
    expect(money(0)).toBe("$0.00");
    expect(money(null)).toBe("—");
    expect(money(Number.NaN)).toBe("—");
  });

  it("keeps a third decimal for small hourly rates", () => {
    expect(rate(0.114227)).toBe("$0.114");
    expect(rate(4)).toBe("$4.00");
  });

  it("formats percentages", () => {
    expect(percent(139.71)).toBe("139.7%");
    expect(percent(150, 0)).toBe("150%");
    expect(percent(null)).toBe("—");
    expect(wholePercent(60)).toBe("60%");
    expect(wholePercent(62.5)).toBe("62.5%");
  });

  it("shows sub-hour run times in minutes", () => {
    expect(hours(0.5)).toBe("30 min");
    expect(hours(0.1)).toBe("6 min");
    expect(hours(2.25)).toBe("2.25 hr");
  });
});
