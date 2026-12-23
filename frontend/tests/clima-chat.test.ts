import { describe, expect, it } from "vitest";
import { mentions } from "@/components/clima/chat";

describe("Clima's quick replies", () => {
  it("matches any of a locale's words, ignoring case", () => {
    expect(mentions("Where is the EVIDENCE for this?", "source|evidence|document")).toBe(true);
    expect(mentions("What happens next?", "happens next")).toBe(true);
    expect(mentions("Explain the scale", "source|evidence|document")).toBe(false);
  });

  it("treats translated words as text, never as a pattern", () => {
    expect(() => mentions("Qual é o nível?", "nível (escala|nível")).not.toThrow();
    expect(mentions("Qual é o nível?", "nível (escala|nível")).toBe(true);
    expect(mentions("price?", "c++|?")).toBe(true);
    expect(mentions("anything", "||")).toBe(false);
  });
});
