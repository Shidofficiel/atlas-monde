// @vitest-environment node
import { describe, expect, it } from "vitest";
import { checkLinks } from "./check-all.ts";

const okResponse = () => new Response(null, { status: 200 });
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Faux `fetch` qui retient le nombre de requêtes en vol, au total et par hôte. */
function probe(respond: (url: URL) => Promise<Response> | Response) {
  const inFlight = new Map<string, number>();
  const peak = { total: 0, host: new Map<string, number>() };
  const fetchFn: typeof fetch = async (input) => {
    const url = new URL(String(input));
    const now = (inFlight.get(url.host) ?? 0) + 1;
    inFlight.set(url.host, now);
    peak.host.set(url.host, Math.max(peak.host.get(url.host) ?? 0, now));
    const total = [...inFlight.values()].reduce((a, b) => a + b, 0);
    peak.total = Math.max(peak.total, total);
    try {
      return await respond(url);
    } finally {
      inFlight.set(url.host, (inFlight.get(url.host) ?? 1) - 1);
    }
  };
  return { fetchFn, peak };
}

const entries = (host: string, n: number): [string, string[]][] =>
  Array.from({ length: n }, (_, i) => [`https://${host}/p${i}`, ["F.json"]]);

describe("checkLinks", () => {
  it("rend un résultat par URL dans l'ordre de l'entrée, avec les fichiers", async () => {
    const { fetchFn } = probe((url) =>
      url.pathname === "/dead"
        ? new Response(null, { status: 404 })
        : okResponse(),
    );
    const results = await checkLinks(
      new Map([
        ["https://a.example/ok", ["A.json"]],
        ["https://b.example/dead", ["B.json"]],
      ]),
      { fetchFn, retryDelayMs: 0 },
    );
    expect(results.map((r) => [r.status, r.files])).toEqual([
      ["ok", ["A.json"]],
      ["fail", ["B.json"]],
    ]);
  });

  it("au plus 2 requêtes à la fois par hôte", async () => {
    const { fetchFn, peak } = probe(async () => {
      await wait(5);
      return okResponse();
    });
    const urls = new Map([
      ...entries("a.example", 8),
      ...entries("b.example", 8),
    ]);
    const results = await checkLinks(urls, { fetchFn, retryDelayMs: 0 });
    expect(results.every((r) => r.status === "ok")).toBe(true);
    expect(peak.host.get("a.example")).toBe(2);
    expect(peak.host.get("b.example")).toBe(2);
  });

  it("au plus `concurrency` requêtes à la fois au total", async () => {
    const { fetchFn, peak } = probe(async () => {
      await wait(5);
      return okResponse();
    });
    const urls = new Map(
      ["a", "b", "c", "d", "e", "f"].flatMap((h) => entries(`${h}.example`, 3)),
    );
    await checkLinks(urls, { fetchFn, retryDelayMs: 0, concurrency: 3 });
    expect(peak.total).toBe(3);
  });

  it("un hôte qui ne répond plus est abandonné après 3 liens de suite sans réponse", async () => {
    let calls = 0;
    const fetchFn: typeof fetch = async (input) => {
      if (String(input).includes("down.example")) {
        calls++;
        throw new TypeError("fetch failed");
      }
      return okResponse();
    };
    const urls = new Map([
      ...entries("down.example", 10),
      ...entries("up.example", 2),
    ]);
    const results = await checkLinks(urls, {
      fetchFn,
      retryDelayMs: 0,
      perHost: 1,
      maxHostStrikes: 3,
    });
    const down = results.filter((r) => r.url.includes("down.example"));
    expect(down.every((r) => r.status === "warn")).toBe(true);
    expect(down.filter((r) => r.detail.includes("non testé"))).toHaveLength(7);
    expect(calls).toBe(9);
    expect(
      results
        .filter((r) => r.url.includes("up.example"))
        .every((r) => r.status === "ok"),
    ).toBe(true);
  });

  it("un échec net (404) ne compte pas contre l'hôte", async () => {
    const { fetchFn } = probe(() => new Response(null, { status: 404 }));
    const results = await checkLinks(new Map(entries("a.example", 6)), {
      fetchFn,
      retryDelayMs: 0,
      perHost: 1,
      maxHostStrikes: 2,
    });
    expect(results.every((r) => r.status === "fail")).toBe(true);
    expect(results.some((r) => r.detail.includes("non testé"))).toBe(false);
  });

  it("un blocage connu des robots (403) ne fait pas abandonner l'hôte", async () => {
    const { fetchFn } = probe(() => new Response(null, { status: 403 }));
    const results = await checkLinks(new Map(entries("blocked.example", 6)), {
      fetchFn,
      retryDelayMs: 0,
      perHost: 1,
      maxHostStrikes: 2,
      botBlocked: ["https://blocked.example/"],
    });
    expect(results.every((r) => r.status === "warn")).toBe(true);
    expect(results.some((r) => r.detail.includes("non testé"))).toBe(false);
  });

  it("une URL mal formée est un avertissement, elle ne fait pas tomber le contrôle", async () => {
    const { fetchFn } = probe(okResponse);
    const results = await checkLinks(new Map([["https://", ["F.json"]]]), {
      fetchFn,
      retryDelayMs: 0,
    });
    expect(results).toHaveLength(1);
    expect(results[0]?.status).not.toBe("ok");
  });
});
