import { describe, expect, it } from "vitest";
import { entityKindForSport, sportPlate } from "./sportPlates";

describe("sportPlate", () => {
  it("maps tennis and combat, else football", () => {
    expect(sportPlate("Tennis")).toBe("/desk/sport-tennis.jpg");
    expect(sportPlate("UFC")).toBe("/desk/sport-combat.jpg");
    expect(sportPlate("Football", "Eliteserien")).toBe(
      "/desk/sport-football.jpg"
    );
  });
});

describe("entityKindForSport", () => {
  it("uses player art for tennis/combat", () => {
    expect(entityKindForSport("Tennis")).toBe("player");
    expect(entityKindForSport("Football")).toBe("team");
  });
});
