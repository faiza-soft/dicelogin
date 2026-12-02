import { describe, expect, it } from "vitest";
import { fill } from "./flowRunner";

describe("flow variables", () => {
  it("fills known names and leaves unknown ones", () => {
    expect(fill("Hi {{profile.name}}, {{ search }} {{missing}}", { "profile.name": "Shop 1", search: "boots" })).toBe("Hi Shop 1, boots {{missing}}");
  });
  it("doesn't run anything in the text", () => {
    expect(fill("{{x}}", { x: "${process.exit()}" })).toBe("${process.exit()}");
  });
});
