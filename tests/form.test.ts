import { describe, expect, it } from "vitest";
import { formFromInputs, inputsFromForm, isNegative, parseNumber } from "@/lib/form";
import { EXAMPLE_3D, EXAMPLE_LASER } from "@/lib/pricing";

describe("parseNumber", () => {
  it("parses decimals", () => {
    expect(parseNumber("2.9")).toBe(2.9);
    expect(parseNumber(" 12 ")).toBe(12);
    expect(parseNumber("0.")).toBe(0);
  });

  it("returns the fallback for blank or non-numeric input", () => {
    expect(parseNumber("")).toBe(0);
    expect(parseNumber("   ", 7)).toBe(7);
    expect(parseNumber("abc", 3)).toBe(3);
  });

  it("turns negatives into zero", () => {
    expect(parseNumber("-4")).toBe(0);
  });
});

describe("isNegative", () => {
  it("flags only real negative numbers", () => {
    expect(isNegative("-1")).toBe(true);
    expect(isNegative("-")).toBe(false);
    expect(isNegative("")).toBe(false);
    expect(isNegative("0")).toBe(false);
  });
});

describe("form round trip", () => {
  it("round-trips both examples exactly", () => {
    expect(inputsFromForm(formFromInputs(EXAMPLE_3D))).toEqual(EXAMPLE_3D);
    expect(inputsFromForm(formFromInputs(EXAMPLE_LASER))).toEqual(EXAMPLE_LASER);
  });

  it("stores numbers as strings and leaves other fields alone", () => {
    const form = formFromInputs(EXAMPLE_3D);
    expect(form.orderQuantity).toBe("25");
    expect(form.jobType).toBe("3d");
    expect(form.shippingPassThrough).toBe(true);
    expect(form.partName).toBe(EXAMPLE_3D.partName);
  });

  it("applies neutral fallbacks for blank fields", () => {
    const form = {
      ...formFromInputs(EXAMPLE_3D),
      orderQuantity: "",
      unitsPerBatch: "",
      marginPct: "",
      machineLifeYears: "",
      machineBufferFactor: "",
      filamentGrams: "",
    };
    expect(inputsFromForm(form)).toMatchObject({
      orderQuantity: 1,
      unitsPerBatch: 1,
      marginPct: 60,
      machineLifeYears: 3,
      machineBufferFactor: 1,
      filamentGrams: 0,
    });
  });

  it("keeps a numeric-looking part name as a string", () => {
    const form = { ...formFromInputs(EXAMPLE_3D), partName: "42" };
    expect(inputsFromForm(form).partName).toBe("42");
  });
});
