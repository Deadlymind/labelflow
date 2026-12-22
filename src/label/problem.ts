/** Something a person has to put right. `text` is a key of the dictionary, `values` go into its braces. */
export type Problem = { text: string; values?: Record<string, string | number> };

/** Thrown when a file or a setting cannot be used. The message is ready for the dictionary. */
export class LabelError extends Error {
  readonly problem: Problem;
  constructor(text: string, values?: Problem["values"]) {
    super(text);
    this.problem = { text, values };
  }
}
