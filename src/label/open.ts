// Opens table files without holding up the page.
import { LabelError } from "./problem";
import type { Answer, Workbook } from "./workbook";

export const tableFiles = ".csv,.tsv,.txt,.xlsx,.xls,.ods";
export const largest = 20 * 1024 * 1024;

export async function openTable(file: File, language: string): Promise<Workbook> {
  if (file.size > largest) throw new LabelError("{name} is larger than 20 MB. Keep only the columns you print and save it again.", { name: file.name });
  const bytes = await file.arrayBuffer();
  const worker = new Worker(new URL("./workbook.worker.ts", import.meta.url), { type: "module" });
  try {
    const answer = await new Promise<Answer>((resolve, reject) => {
      worker.onmessage = (event: MessageEvent<Answer>) => resolve(event.data);
      worker.onerror = () => reject(new LabelError("{name} could not be read. Save it again as .xlsx or .csv and try that.", { name: file.name }));
      worker.postMessage({ bytes, name: file.name, language }, [bytes]);
    });
    if ("problem" in answer) throw new LabelError(answer.problem.text, answer.problem.values);
    return answer.ok;
  } finally {
    worker.terminate();
  }
}
