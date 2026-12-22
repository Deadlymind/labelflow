import { describe, expect, it } from "vitest";
import { openWork } from "./work-file";

const file = (content: string) => new File([content], "jars.labelflow");
const dot = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";

describe("a saved work file", () => {
  it("brings its pictures along", async () => {
    const kept = await openWork(file(JSON.stringify({ labelflow: 1, project: { name: "x" }, pictures: [{ id: "a", name: "dot.png", w: 1, h: 1, data: `data:image/png;base64,${dot}` }] })));
    expect(kept.project).toEqual({ name: "x" });
    expect(kept.pictures).toHaveLength(1);
    expect(kept.pictures[0].blob.type).toBe("image/png");
    expect(kept.pictures[0].blob.size).toBe(70);
  });

  it("takes no pictures from elsewhere", async () => {
    const pictures = ["https://example.com/a.png", "data:image/svg+xml;base64,PHN2Zz48L3N2Zz4=", "data:text/html;base64,PGI+", 7].map((data) => ({ id: "a", name: "", w: 1, h: 1, data }));
    expect((await openWork(file(JSON.stringify({ labelflow: 1, project: {}, pictures })))).pictures).toEqual([]);
  });

  it("refuses other files", async () => {
    for (const wrong of ["", "not json", "[]", '{"project":{}}', "null"]) {
      await expect(openWork(file(wrong))).rejects.toThrow("is not a file from LabelFlow");
    }
  });
});
