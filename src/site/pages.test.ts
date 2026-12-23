import { describe, expect, it } from "vitest";
import { inspect } from "@/label/inspect";
import { guideLabels, slip } from "./guide-labels";
import { split } from "./headline";
import { answerOf, questions } from "./questions";

/** A pretend typeface: every letter is a third as wide as it is tall. */
const ruler = () => (text: string) => text.length / 3;

describe("the labels of the guide", () => {
  const labels = guideLabels();

  it("have one fault, and it is the slip that the page talks about", () => {
    const found = Object.entries(labels).flatMap(([id, { ready, values }]) => inspect(ready, values, ruler).map((one) => [id, one.part, one.text]));
    expect(found).toEqual([["slip", "code", "One of these digits is wrong. If the others are right, the last one is {digit}."]]);
    expect(labels.slip.values.cells).toContain(slip);
  });

  it("keep every part on the label", () => {
    for (const { ready } of Object.values(labels)) {
      const { w, h, parts } = ready.design;
      for (const part of parts) expect([part.id, part.x >= 0, part.y >= 0, part.x + part.w <= w + 0.01, part.y + part.h <= h + 0.01]).toEqual([part.id, true, true, true, true]);
    }
  });
});

describe("the questions", () => {
  it("have answers with the numbers of this version", () => {
    const answers = questions.map(answerOf);
    expect(answers.filter((text) => /[{}]/.test(text))).toEqual([]);
    expect(answers[1]).toContain("5,000 rows and 80 columns");
    expect(answers[2]).toContain("4 to 80 labels");
    expect(questions).toHaveLength(10);
  });
});

describe("a headline on labels", () => {
  it("is split into labels of about the same width", () => {
    expect(split("Every row gets its own label", 3)).toEqual(["Every row", "gets its", "own label"]);
    expect(split("FAQ", 3)).toEqual(["FAQ"]);
    expect(split("Page not found", 3)).toEqual(["Page", "not", "found"]);
  });
});
