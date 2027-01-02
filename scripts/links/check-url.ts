type LinkStatus = "ok" | "warn" | "fail";
export type LinkResult = {
  url: string;
  status: LinkStatus;
  detail: string;
  /** Fichiers qui citent le lien. */
  files: string[];
};

/** Résultat d'un lien ; `unreachable` : 3 essais sans réponse utile (panne, délai, 429, 5xx), pas un blocage connu. */
export type UrlCheck = Omit<LinkResult, "files"> & { unreachable?: true };

export type UrlCheckOptions = {
  /** Préfixes d'URL dont le 403 est un blocage des robots connu : avertissement, pas échec. */
  botBlocked?: readonly string[];
  /** Pause avant un nouvel essai, multipliée par le numéro de l'essai. */
  retryDelayMs?: number;
  /** Délai par essai : une page qui ne répond pas ne doit pas bloquer la file. */
  timeoutMs?: number;
  /** Remplace `fetch` (tests hors réseau). */
  fetchFn?: typeof fetch;
};

const ATTEMPTS = 3;

/**
 * Pages pour humains qui répondent 403 aux robots alors qu'elles existent (vérifié à la main).
 * Un 404, un 410 ou une erreur DNS restent des échecs, même ici.
 */
const BOT_BLOCKED: readonly string[] = [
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
  opts: UrlCheckOptions = {},
): Promise<UrlCheck> {
  const {
    botBlocked = BOT_BLOCKED,
    retryDelayMs = 1000,
    timeoutMs = 15_000,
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
  return {
    url,
    status: "warn",
    detail: `${last} après ${ATTEMPTS} essais`,
    unreachable: true,
  };
}
