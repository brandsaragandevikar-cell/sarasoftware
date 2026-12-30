import { describe, expect, it } from "vitest";
import { inParts, loadPage, runParts } from "./in-parts";

/** A list on a server that never answers with more than 1000 rows */
function server(total: number) {
  const asked: [number, number][] = [];
  const load = async (from: number, limit: number) => {
    asked.push([from, limit]);
    const count = Math.max(0, Math.min(limit, 1000, total - from));
    return { rows: Array.from({ length: count }, (_, i) => from + i), total };
  };
  return { asked, load };
}

describe("loadPage", () => {
  it("loads a page of 10,000 rows completely and in order", async () => {
    const { asked, load } = server(25_400);
    const page = await loadPage(10_000, 10_000, load);
    expect(page.total).toBe(25_400);
    expect(page.rows).toEqual(Array.from({ length: 10_000 }, (_, i) => 10_000 + i));
    expect(asked).toHaveLength(10);
  });

  it("asks once for a small page, and never past the end of the list", async () => {
    const small = server(320);
    expect((await loadPage(0, 100, small.load)).rows).toHaveLength(100);
    expect(small.asked).toEqual([[0, 100]]);

    const short = server(1_200);
    expect((await loadPage(0, 100_000, short.load)).rows).toHaveLength(1_200);
    expect(short.asked).toEqual([[0, 1000], [1000, 200]]);
  });
});

describe("runParts", () => {
  it("does every part once, a few at a time, and keeps the order", async () => {
    let running = 0;
    let most = 0;
    const done = await runParts(inParts(Array.from({ length: 1_050 }, (_, i) => i), 100), async (part) => {
      most = Math.max(most, ++running);
      await new Promise((resolve) => setTimeout(resolve, 1));
      running--;
      return part.length;
    });
    expect(done).toEqual([...Array(10).fill(100), 50]);
    expect(most).toBeLessThanOrEqual(5);
  });
});
