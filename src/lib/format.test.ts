import { describe, expect, it } from "vitest";
import { addDays, firstPhone, formatDateFR, initials, safeFilename, todayKinshasa } from "./format.ts";

describe("format", () => {
  it("donne la date de Kinshasa (UTC+1)", () => {
    expect(todayKinshasa(new Date("2026-12-05T23:30:00Z"))).toBe("2026-12-06");
    expect(todayKinshasa(new Date("2026-12-05T22:30:00Z"))).toBe("2026-12-05");
  });
  it("ajoute des jours sans dérive de fuseau", () => {
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(addDays("2028-02-28", 1)).toBe("2028-02-29");
  });
  it("formate et nettoie", () => {
    expect(formatDateFR("2026-12-05")).toBe("05/12/2026");
    expect(formatDateFR(null)).toBe("--/--/----");
    expect(initials("  jean  mukendi kabasele")).toBe("JM");
    expect(initials("")).toBe("GIS");
    expect(safeFilename("Certificat Hôtel « Élysée »/../x")).toBe("Certificat-Hotel-Elysee-..-x");
    expect(safeFilename("a/b\\c")).not.toMatch(/[/\\]/);
    expect(firstPhone("+243 81 / +243 99")).toBe("+243 81");
  });
});
