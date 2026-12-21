export const guide = {
  kind: "Batch printing",
  input: "CSV, TSV, TXT, XLS, XLSX, ODS",
  output: "PDF",
  steps: [
    "Open a spreadsheet with one header row and one record per person.",
    "Choose a format, map the columns and set the margins and spacing.",
    "Check the sheet preview and print a test page at actual size.",
  ],
  question: "Can I reuse a partly printed sheet?",
  answer:
    "Yes. For labels and badges, skip the occupied positions on the first page.",
} as const;
