// @vitest-environment node
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import {
  checkLinks,
  checkUrl,
  collectUrls,
  type LinkCheckOptions,
} from "./check-links.ts";

let server: Server;
let base: string;
/** Réponses successives par chemin ; la dernière se répète. */
const script = new Map<string, number[]>();
const hits = new Map<string, number>();

beforeAll(async () => {
  server = createServer((req, res) => {
    const path = req.url ?? "/";
    hits.set(path, (hits.get(path) ?? 0) + 1);
    const steps = script.get(path) ?? [200];
    const status = steps[Math.min((hits.get(path) ?? 1) - 1, steps.length - 1)];
    res.writeHead(status ?? 200, { "content-type": "text/plain" });
    res.end("x".repeat(1000));
  });
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
afterAll(() => {
  server.close();
});
beforeEach(() => {
  script.clear();
  hits.clear();
});

const opts: LinkCheckOptions = { retryDelayMs: 0, timeoutMs: 2000 };

describe("checkUrl", () => {
  it("un 200 est ok, en un seul essai", async () => {
    const r = await checkUrl(`${base}/ok`, opts);
    expect(r.status).toBe("ok");
    expect(hits.get("/ok")).toBe(1);
  });

  it("un 404 échoue sans nouvel essai", async () => {
    script.set("/gone", [404]);
    const r = await checkUrl(`${base}/gone`, opts);
    expect(r.status).toBe("fail");
    expect(r.detail).toContain("404");
    expect(hits.get("/gone")).toBe(1);
  });

  it("un 410 échoue", async () => {
    script.set("/gone", [410]);
    expect((await checkUrl(`${base}/gone`, opts)).status).toBe("fail");
  });

  it("un nom de domaine inexistant (DNS) échoue, sans réseau", async () => {
    // Même forme d'erreur que `fetch` de Node (undici) : TypeError dont la cause porte le code.
    let calls = 0;
    const fetchFn: typeof fetch = async () => {
      calls++;
      throw new TypeError("fetch failed", {
        cause: Object.assign(
          new Error("getaddrinfo ENOTFOUND nonexistent.invalid"),
          {
            code: "ENOTFOUND",
          },
        ),
      });
    };
    const r = await checkUrl("https://nonexistent.invalid/", {
      ...opts,
      fetchFn,
    });
    expect(r.status).toBe("fail");
    expect(r.detail).toMatch(/DNS|ENOTFOUND/);
    expect(calls).toBe(1);
  });

  it("une autre erreur réseau (connexion refusée) n'est qu'un avertissement après 3 essais", async () => {
    let calls = 0;
    const fetchFn: typeof fetch = async () => {
      calls++;
      throw new TypeError("fetch failed", {
        cause: Object.assign(new Error("connect ECONNREFUSED"), {
          code: "ECONNREFUSED",
        }),
      });
    };
    const r = await checkUrl("https://down.example/", { ...opts, fetchFn });
    expect(r.status).toBe("warn");
    expect(r.detail).toContain("ECONNREFUSED");
    expect(calls).toBe(3);
  });

  it("un 429 permanent donne un avertissement après 3 essais", async () => {
    script.set("/slow", [429]);
    const r = await checkUrl(`${base}/slow`, opts);
    expect(r.status).toBe("warn");
    expect(r.detail).toContain("429");
    expect(hits.get("/slow")).toBe(3);
  });

  it("une erreur 503 passagère est rattrapée au deuxième essai", async () => {
    script.set("/flaky", [503, 200]);
    const r = await checkUrl(`${base}/flaky`, opts);
    expect(r.status).toBe("ok");
    expect(hits.get("/flaky")).toBe(2);
  });

  it("un 503 permanent donne un avertissement après 3 essais", async () => {
    script.set("/down", [503]);
    const r = await checkUrl(`${base}/down`, opts);
    expect(r.status).toBe("warn");
    expect(hits.get("/down")).toBe(3);
  });

  it("un 403 est un avertissement seulement pour les préfixes de l'exception", async () => {
    script.set("/bot/page", [403]);
    script.set("/other/page", [403]);
    const withList: LinkCheckOptions = {
      ...opts,
      botBlocked: [`${base}/bot/`],
    };
    expect((await checkUrl(`${base}/bot/page`, withList)).status).toBe("warn");
    expect((await checkUrl(`${base}/other/page`, withList)).status).toBe(
      "fail",
    );
  });

  it("un 404 reste un échec même sur un préfixe de l'exception", async () => {
    script.set("/bot/page", [404]);
    const r = await checkUrl(`${base}/bot/page`, {
      ...opts,
      botBlocked: [`${base}/bot/`],
    });
    expect(r.status).toBe("fail");
  });
});

describe("collectUrls", () => {
  it("lit les liens humains et le registre, sans les URL d'API ni les doublons", () => {
    const root = mkdtempSync(join(tmpdir(), "atlas-links-"));
    try {
      mkdirSync(join(root, "data"), { recursive: true });
      mkdirSync(join(root, "public/data/countries"), { recursive: true });
      writeFileSync(
        join(root, "data/sources.json"),
        JSON.stringify({
          sources: [{ id: "a", methodologyUrl: "https://a.example/m" }],
        }),
      );
      const fact = {
        queryUrl: "https://api.example/q",
        humanUrl: "https://a.example/h",
        crossCheck: { queryUrl: "https://api.example/q2" },
      };
      writeFileSync(
        join(root, "public/data/countries/FRA.json"),
        JSON.stringify({ iso3: "FRA", economy: { gdp: fact, pop: fact } }),
      );
      const urls = collectUrls(root);
      expect([...urls.keys()].sort()).toEqual([
        "https://a.example/h",
        "https://a.example/m",
      ]);
      expect(urls.get("https://a.example/h")).toEqual(["FRA.json"]);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });
});

describe("checkLinks", () => {
  it("regroupe les résultats par URL", async () => {
    script.set("/dead", [404]);
    const results = await checkLinks(
      new Map([
        [`${base}/ok`, ["A.json"]],
        [`${base}/dead`, ["B.json"]],
      ]),
      opts,
    );
    expect(results.map((r) => [r.url.slice(base.length), r.status])).toEqual([
      ["/ok", "ok"],
      ["/dead", "fail"],
    ]);
    expect(results[1]?.files).toEqual(["B.json"]);
  });
});
