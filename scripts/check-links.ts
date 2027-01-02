import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

export type LinkStatus = "ok" | "warn" | "fail";
export type LinkResult = {
  url: string;
  status: LinkStatus;
  detail: string;
  /** Fichiers qui citent le lien. */
  files: string[];
};

export type LinkCheckOptions = {
  /** Préfixes d'URL dont le 403 est un blocage des robots connu : avertissement, pas échec. */
  botBlocked?: readonly string[];
  /** Pause avant un nouvel essai, multipliée par le numéro de l'essai. */
  retryDelayMs?: number;
  timeoutMs?: number;
  /** Nombre de vérifications simultanées. */
  concurrency?: number;
  /** Remplace `fetch` (tests hors réseau). */
  fetchFn?: typeof fetch;
};

const ATTEMPTS = 3;

/**
 * Pages pour humains qui répondent 403 aux robots alors qu'elles existent (vérifié à la main).
 * Un 404, un 410 ou une erreur DNS restent des échecs, même ici.
 */
export const BOT_BLOCKED: readonly string[] = [
  "https://data.worldbank.org/indicator/",
  "https://comtradeplus.un.org/",
  // Répond 200 depuis un poste, 403 depuis les exécuteurs GitHub (IP de centre de données).
  "https://www.imf.org/external/datamapper/",
];

const USER_AGENT = "atlas-monde-link-check";

/** Cherche un code d'erreur réseau (ENOTFOUND...) dans la chaîne des causes de `fetch`. */
function errorCode(err: unknown): string | undefined {
  const seen = new Set<unknown>();
  const queue: unknown[] = [err];
  while (queue.length > 0) {
    const e = queue.shift();
    if (typeof e !== "object" || e === null || seen.has(e)) continue;
    seen.add(e);
    const { code, cause, errors } = e as {
      code?: unknown;
      cause?: unknown;
      errors?: unknown;
    };
    if (typeof code === "string") return code;
    queue.push(cause, ...(Array.isArray(errors) ? errors : []));
  }
  return undefined;
}

const sleep = (ms: number) =>
  ms > 0 ? new Promise<void>((r) => setTimeout(r, ms)) : Promise.resolve();

/** Vérifie un lien : 3 essais au plus, 404/410/DNS échouent, le reste douteux avertit. */
export async function checkUrl(
  url: string,
  opts: LinkCheckOptions = {},
): Promise<Omit<LinkResult, "files">> {
  const {
    botBlocked = BOT_BLOCKED,
    retryDelayMs = 1000,
    timeoutMs = 20_000,
    fetchFn = fetch,
  } = opts;
  let last = "";
  for (let attempt = 1; attempt <= ATTEMPTS; attempt++) {
    if (attempt > 1) await sleep(retryDelayMs * (attempt - 1));
    try {
      const res = await fetchFn(url, {
        headers: { "user-agent": USER_AGENT },
        redirect: "follow",
        signal: AbortSignal.timeout(timeoutMs),
      });
      await res.body?.cancel();
      const { status } = res;
      if (status < 400) return { url, status: "ok", detail: `HTTP ${status}` };
      last = `HTTP ${status}`;
      if (status === 404 || status === 410)
        return { url, status: "fail", detail: last };
      if (status === 401 || status === 403) {
        const blocked = botBlocked.some((p) => url.startsWith(p));
        return {
          url,
          status: blocked ? "warn" : "fail",
          detail: blocked ? `${last} (blocage des robots connu)` : last,
        };
      }
      if (status < 429 || (status > 429 && status < 500))
        return { url, status: "fail", detail: last };
    } catch (err) {
      const code = errorCode(err);
      if (code === "ENOTFOUND")
        return { url, status: "fail", detail: "DNS : domaine introuvable" };
      last = code ?? (err instanceof Error ? err.name : "erreur réseau");
    }
  }
  return { url, status: "warn", detail: `${last} après ${ATTEMPTS} essais` };
}

/** Clés d'URL d'API : reproductibles via `data:refresh`, pas des liens pour l'utilisateur. */
const SKIPPED_KEYS = new Set(["queryUrl"]);

function walk(node: unknown, visit: (url: string) => void): void {
  if (Array.isArray(node)) {
    for (const n of node) walk(n, visit);
  } else if (typeof node === "object" && node !== null) {
    for (const [key, value] of Object.entries(node)) {
      if (SKIPPED_KEYS.has(key)) continue;
      if (typeof value === "string") {
        if (key.endsWith("Url") && /^https?:\/\//.test(value)) visit(value);
      } else walk(value, visit);
    }
  }
}

/** Liens affichés à l'utilisateur (`*Url` sauf `queryUrl`) du registre et des fiches, sans doublon. */
export function collectUrls(root: string): Map<string, string[]> {
  const urls = new Map<string, string[]>();
  const scan = (file: string, label: string) => {
    walk(JSON.parse(readFileSync(file, "utf8")), (url) => {
      const files = urls.get(url) ?? [];
      if (!files.includes(label)) files.push(label);
      urls.set(url, files);
    });
  };
  scan(join(root, "data/sources.json"), "sources.json");
  const dir = join(root, "public/data/countries");
  if (existsSync(dir)) {
    for (const f of readdirSync(dir).sort()) {
      if (f.endsWith(".json") && f !== "index.json") scan(join(dir, f), f);
    }
  }
  return urls;
}

/** Vérifie tous les liens, quelques-uns à la fois ; l'ordre du résultat suit celui de l'entrée. */
export async function checkLinks(
  urls: Map<string, string[]>,
  opts: LinkCheckOptions = {},
): Promise<LinkResult[]> {
  const entries = [...urls];
  const results: LinkResult[] = new Array(entries.length);
  let next = 0;
  const worker = async () => {
    while (next < entries.length) {
      const i = next++;
      const entry = entries[i];
      if (!entry) continue;
      const [url, files] = entry;
      results[i] = { ...(await checkUrl(url, opts)), files };
    }
  };
  await Promise.all(
    Array.from(
      { length: Math.min(opts.concurrency ?? 4, entries.length) },
      worker,
    ),
  );
  return results;
}

if (import.meta.main) {
  const urls = collectUrls(".");
  const results = await checkLinks(urls);
  for (const r of results.filter((x) => x.status !== "ok")) {
    const tag = r.status === "fail" ? "ERREUR" : "avertissement";
    console.log(`  ${tag} ${r.url} : ${r.detail} (${r.files.join(", ")})`);
  }
  const count = (s: LinkStatus) => results.filter((r) => r.status === s).length;
  console.log(
    `check-links : ${results.length} lien(s), ${count("warn")} avertissement(s), ${count("fail")} erreur(s)`,
  );
  if (count("fail") > 0) process.exit(1);
}
