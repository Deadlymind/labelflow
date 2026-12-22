import { LabelError } from "./problem";
import { type Answer, readWorkbook, type Request } from "./workbook";

const scope = self as unknown as { onmessage: ((event: MessageEvent<Request>) => void) | null; postMessage: (answer: Answer) => void };
scope.onmessage = async ({ data }) => {
  try {
    scope.postMessage({ ok: await readWorkbook(data) });
  } catch (error) {
    scope.postMessage({ problem: error instanceof LabelError ? error.problem : { text: "{name} could not be read. Save it again as .xlsx or .csv and try that.", values: { name: data.name } } });
  }
};
