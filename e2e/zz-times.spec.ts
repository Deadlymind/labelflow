// Temporary: where the time goes. Writes e2e/.shots/times.txt and is removed again.
import { appendFileSync, mkdirSync } from "node:fs";
import { type CDPSession, expect, type Page, test } from "@playwright/test";
import { cell, downloaded, drag, onLabel, openEditor, readPdf } from "./bench";

const csv = (name: string, text: string) => ({ name, mimeType: "text/csv", buffer: Buffer.from(text) });
const files = (page: Page) => page.locator('input[type="file"]').first();

const say = (text: string) => {
  mkdirSync("e2e/.shots", { recursive: true });
  appendFileSync("e2e/.shots/times.txt", `${text}\n`);
};
type Frame = { functionName: string; url: string; lineNumber: number; columnNumber: number };
type Profile = { nodes: { id: number; callFrame: Frame; children?: number[] }[]; samples: number[]; timeDeltas: number[] };

function summary(profile: Profile, title: string, most = 34) {
  const self = new Map<string, number>();
  const frames = new Map(profile.nodes.map((node) => [node.id, node.callFrame]));
  let all = 0;
  profile.samples.forEach((id, index) => {
    const frame = frames.get(id);
    if (!frame) return;
    const name = `${frame.functionName || "(anonymous)"} ${frame.url.split("/").pop() ?? ""}:${frame.lineNumber}:${frame.columnNumber}`;
    const time = profile.timeDeltas[index] / 1000;
    all += time;
    self.set(name, (self.get(name) ?? 0) + time);
  });
  say(`\n## ${title}: ${Math.round(all)} ms`);
  for (const [name, time] of [...self].sort((a, b) => b[1] - a[1]).slice(0, most)) say(`${time.toFixed(0).padStart(7)} ms  ${((time / all) * 100).toFixed(1).padStart(5)} %  ${name}`);
}
async function profiled(session: CDPSession, title: string, work: () => Promise<unknown>) {
  await session.send("Profiler.enable");
  await session.send("Profiler.setSamplingInterval", { interval: 400 });
  await session.send("Profiler.start");
  await work();
  const { profile } = (await session.send("Profiler.stop")) as unknown as { profile: Profile };
  summary(profile, title);
}

const watching = () => {
  const seen = { keys: 0, long: [] as number[], events: [] as string[] };
  (window as unknown as { seen: typeof seen }).seen = seen;
  const add = window.addEventListener.bind(window);
  window.addEventListener = ((type: string, ...rest: [EventListener]) => {
    if (type === "keydown" && !seen.keys) seen.keys = performance.now();
    add(type, ...rest);
  }) as typeof window.addEventListener;
  new PerformanceObserver((list) => {
    for (const entry of list.getEntries()) seen.long.push(Math.round(entry.startTime), Math.round(entry.duration));
  }).observe({ type: "longtask", buffered: true });
  new PerformanceObserver((list) => {
    for (const entry of list.getEntries()) seen.events.push(`${entry.name} ${Math.round(entry.duration)}`);
  }).observe({ type: "event", buffered: true, durationThreshold: 40 } as PerformanceObserverInit);
};
const started = (page: Page) =>
  page.evaluate(() => {
    const { seen } = window as unknown as { seen: { keys: number; long: number[] } };
    const [visit] = performance.getEntriesByType("navigation") as PerformanceNavigationTiming[];
    const paint = performance.getEntriesByName("first-contentful-paint")[0]?.startTime ?? 0;
    return `first paint ${Math.round(paint)}, load ${Math.round(visit.loadEventEnd)}, keys work ${Math.round(seen.keys)}, long tasks ${JSON.stringify(seen.long)}`;
  });
const events = (page: Page) =>
  page.evaluate(() => {
    const { seen } = window as unknown as { seen: { events: string[] } };
    const slowest = new Map<string, number>();
    for (const event of seen.events) {
      const [name, time] = event.split(" ");
      slowest.set(name, Math.max(slowest.get(name) ?? 0, Number(time)));
    }
    seen.events.length = 0;
    return JSON.stringify([...slowest]);
  });

test.describe.configure({ mode: "serial" });

test("how long pages take to start", async ({ page }) => {
  await page.addInitScript(watching);
  const session = await page.context().newCDPSession(page);
  for (const rate of [1, 4])
    for (const path of ["/editor/", "/", "/guide/"]) {
      await page.goto("/privacy/");
      await session.send("Emulation.setCPUThrottlingRate", { rate });
      await page.goto(path);
      await page.waitForTimeout(rate * 1500);
      say(`${path} with a ${rate} times slower processor: ${await started(page)}`);
    }
  await session.send("Emulation.setCPUThrottlingRate", { rate: 1 });
  await page.goto("/privacy/");
  await profiled(session, "Opening the editor", async () => {
    await page.goto("/editor/");
    await page.waitForTimeout(2000);
  });
});

test("how long a large file takes", async ({ page }) => {
  test.setTimeout(120_000);
  const session = await page.context().newCDPSession(page);
  await openEditor(page);
  const rows = Array.from({ length: 1500 }, (_, index) => `Guest ${index + 1},Table ${1 + (index % 40)},G-${String(index + 1).padStart(5, "0")}`);
  let start = Date.now();
  await files(page).setInputFiles(csv("Harvest_dinner.csv", `Guest,Table,Ticket no\n${rows.join("\n")}\n`));
  await expect(cell(page, "Guest", 1)).toHaveValue("Guest 1");
  say(`\n1500 rows opened after ${Date.now() - start} ms`);
  await expect(page.getByText("All 1500 labels are ready")).toBeVisible({ timeout: 60_000 });
  say(`and all checked after ${Date.now() - start} ms`);
  await profiled(session, "Writing 1500 labels", async () => {
    start = Date.now();
    const { bytes } = await downloaded(page, () => page.getByRole("button", { name: "Download PDF" }).click());
    say(`1500 labels written after ${Date.now() - start} ms, ${bytes.length} bytes, ${readPdf(bytes).pages} pages`);
  });
});

test("how quickly it answers", async ({ page }) => {
  await page.addInitScript(watching);
  const session = await page.context().newCDPSession(page);
  await openEditor(page);
  const rows = Array.from({ length: 1500 }, (_, index) => `Guest ${index + 1},Table ${1 + (index % 40)},G-${String(index + 1).padStart(5, "0")}`);
  await files(page).setInputFiles(csv("Harvest_dinner.csv", `Guest,Table,Ticket no\n${rows.join("\n")}\n`));
  await expect(page.getByText("All 1500 labels are ready")).toBeVisible({ timeout: 60_000 });
  await session.send("Emulation.setCPUThrottlingRate", { rate: 4 });
  await events(page);
  await profiled(session, "Typing twelve letters into a cell, four times slower", async () => {
    await cell(page, "Guest", 2).click();
    await page.keyboard.type("Wendy Oakes.", { delay: 60 });
    await page.waitForTimeout(400);
  });
  say(`typing: ${await events(page)}`);
  for (let turn = 0; turn < 6; turn += 1) await page.getByRole("button", { name: "Next label" }).click();
  await page.waitForTimeout(400);
  say(`leafing: ${await events(page)}`);
  await profiled(session, "Dragging a part, four times slower", async () => {
    await drag(page, await onLabel(page, 20, 18), await onLabel(page, 40, 30));
    await page.waitForTimeout(400);
  });
  say(`dragging: ${await events(page)}`);
  await page.getByRole("searchbox", { name: "Find records" }).click();
  await page.keyboard.type("table 4", { delay: 60 });
  await page.waitForTimeout(1500);
  say(`searching: ${await events(page)}`);
});

type Step = { name: string; ph: string; ts: number; dur?: number; pid: number; tid: number; args?: { name?: string; data?: { url?: string; functionName?: string; elementCount?: number; type?: string }; beginData?: { stackTrace?: unknown }; elementCount?: number; fileName?: string } };
test("what happens while the editor starts", async ({ page, browser }) => {
  await page.addInitScript(watching);
  await browser.startTracing(page, { screenshots: false });
  await page.goto("/editor/");
  await page.waitForTimeout(1500);
  const { traceEvents } = JSON.parse((await browser.stopTracing()).toString()) as { traceEvents: Step[] };
  say(`\n## Starting the editor: ${await started(page)}`);
  const mains = traceEvents.filter(({ ph, name, args }) => ph === "M" && name === "thread_name" && args?.name === "CrRendererMain");
  const busy = (one: Step) => traceEvents.filter(({ ph, name, pid, tid }) => ph === "X" && /RunTask/.test(name) && pid === one.pid && tid === one.tid).reduce((sum, { dur = 0 }) => sum + dur, 0);
  const [main] = [...mains].sort((x, y) => busy(y) - busy(x));
  const steps = traceEvents.filter(({ ph, pid, tid }) => ph === "X" && pid === main.pid && tid === main.tid).sort((x, y) => x.ts - y.ts || (y.dur ?? 0) - (x.dur ?? 0));
  const begin = traceEvents.filter(({ name, pid }) => name === "navigationStart" && pid === main.pid).at(-1)?.ts ?? steps[0].ts;
  const told = ({ args }: Step) => [args?.data?.functionName, args?.data?.url?.split("/").pop(), args?.data?.type, args?.fileName?.split("/").pop(), args?.elementCount].filter(Boolean).join(" ");
  const open: Step[] = [];
  for (const step of steps) {
    if (step.ts < begin || step.ts > begin + 1_200_000) continue;
    while (open.length && open[open.length - 1].ts + (open[open.length - 1].dur ?? 0) <= step.ts) open.pop();
    if ((step.dur ?? 0) >= 3000 && open.length < 9) say(`${String(Math.round((step.ts - begin) / 1000)).padStart(5)} ms ${"  ".repeat(open.length)}${((step.dur ?? 0) / 1000).toFixed(1)} ${step.name} ${told(step)}`);
    open.push(step);
  }
});
