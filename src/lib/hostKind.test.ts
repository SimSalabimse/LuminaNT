import { describe, expect, it } from "vitest";
import { detectHostKind, normalizeHostKind } from "./hostKind";

describe("detectHostKind", () => {
  it("treats run_nt.py as export (operator production)", () => {
    expect(
      detectHostKind({
        runNtExists: true,
      })
    ).toBe("export");
    expect(
      detectHostKind({
        runNtExists: true,
        ntPackageExists: true,
        hasExportDesk: true,
      })
    ).toBe("export");
  });

  it("is engine only when nt/ exists and there is no export desk", () => {
    expect(
      detectHostKind({
        runNtExists: false,
        ntPackageExists: true,
        hasExportDesk: false,
      })
    ).toBe("engine");
  });

  it("is unknown when the folder is open but kind is unclear", () => {
    expect(
      detectHostKind({
        runNtExists: false,
        ntPackageExists: false,
      })
    ).toBe("unknown");
    expect(
      detectHostKind({
        runNtExists: false,
        ntPackageExists: true,
        hasExportDesk: true,
      })
    ).toBe("unknown");
  });
});

describe("normalizeHostKind", () => {
  it("falls back to unknown", () => {
    expect(normalizeHostKind("export")).toBe("export");
    expect(normalizeHostKind("")).toBe("unknown");
    expect(normalizeHostKind("nope")).toBe("unknown");
  });
});
