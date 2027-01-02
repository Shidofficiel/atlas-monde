import {
  checkUrl,
  type LinkResult,
  type UrlCheckOptions,
} from "./check-url.ts";

export type CheckAllOptions = UrlCheckOptions & {
  /** Requêtes simultanées au total. */
  concurrency?: number;
  /** Requêtes simultanées vers un même hôte : la politesse envers les sites cités. */
  perHost?: number;
  /** Liens de suite sans réponse utile après lesquels un hôte est laissé de côté. */
  maxHostStrikes?: number;
};

type Entry = { index: number; url: string; files: string[] };

/** Limite le nombre de tâches en cours ; les autres attendent leur tour. */
function limiter(limit: number) {
  let free = limit;
  const waiting: Array<() => void> = [];
  return async <T>(task: () => Promise<T>): Promise<T> => {
    if (free > 0) free--;
    else await new Promise<void>((resume) => waiting.push(resume));
    try {
      return await task();
    } finally {
      const resume = waiting.shift();
      if (resume) resume();
      else free++;
    }
  };
}

/**
 * Vérifie les liens, `perHost` à la fois par hôte et `concurrency` au total.
 * Un hôte qui ne répond pas `maxHostStrikes` fois de suite (panne, délais, 429) est abandonné : ses
 * liens restants sont signalés « non testé » au lieu de coûter 3 essais chacun.
 * L'ordre du résultat suit celui de l'entrée.
 */
export async function checkLinks(
  urls: Map<string, string[]>,
  opts: CheckAllOptions = {},
): Promise<LinkResult[]> {
  const { concurrency = 8, perHost = 2, maxHostStrikes = 5, ...urlOpts } = opts;
  const results: LinkResult[] = new Array(urls.size);
  const byHost = new Map<string, Entry[]>();
  [...urls].forEach(([url, files], index) => {
    const host = URL.canParse(url) ? new URL(url).host : url;
    byHost.set(host, [...(byHost.get(host) ?? []), { index, url, files }]);
  });
  const limited = limiter(concurrency);

  const drain = async (queue: Entry[], host: { strikes: number }) => {
    for (let entry = queue.shift(); entry; entry = queue.shift()) {
      const { index, url, files } = entry;
      if (host.strikes >= maxHostStrikes) {
        const detail = `hôte abandonné après ${maxHostStrikes} liens sans réponse : non testé`;
        results[index] = { url, status: "warn", detail, files };
        continue;
      }
      const { unreachable, ...checked } = await limited(() =>
        checkUrl(url, urlOpts),
      );
      host.strikes = unreachable ? host.strikes + 1 : 0;
      results[index] = { ...checked, files };
    }
  };

  await Promise.all(
    [...byHost.values()].flatMap((queue) => {
      const host = { strikes: 0 };
      return Array.from({ length: Math.min(perHost, queue.length) }, () =>
        drain(queue, host),
      );
    }),
  );
  return results;
}
