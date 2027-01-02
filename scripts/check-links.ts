import { checkLinks } from "./links/check-all.ts";
import { collectNewUrls, collectUrls } from "./links/collect.ts";
import { summarize } from "./links/summary.ts";

/** Valeur de `--changed-since <ref>`, ou `undefined` si l'option est absente. */
function changedSince(args: string[]): string | undefined {
  const at = args.indexOf("--changed-since");
  if (at === -1) return undefined;
  const ref = args[at + 1];
  if (!ref || ref.startsWith("--"))
    throw new Error("--changed-since demande une référence git");
  return ref;
}

/** Tous les liens, ou seulement ceux absents de `ref` ; sans `ref` lisible, tous (jamais moins que demandé). */
function pickUrls(ref: string | undefined) {
  const all = collectUrls(".");
  if (!ref) return { urls: all, scope: "complet" };
  try {
    const urls = collectNewUrls(".", ref);
    return { urls, scope: `depuis ${ref}`, unchanged: all.size - urls.size };
  } catch (err) {
    console.log(
      `  avertissement : ${(err as Error).message} ; contrôle complet`,
    );
    return { urls: all, scope: "complet" };
  }
}

if (import.meta.main) {
  const { urls, scope, unchanged } = pickUrls(
    changedSince(process.argv.slice(2)),
  );
  const started = Date.now();
  const results = await checkLinks(urls);
  for (const r of results.filter((x) => x.status !== "ok")) {
    const tag = r.status === "fail" ? "ERREUR" : "avertissement";
    console.log(`  ${tag} ${r.url} : ${r.detail} (${r.files.join(", ")})`);
  }
  const seconds = Math.round((Date.now() - started) / 1000);
  console.log(`${summarize(results, { scope, unchanged })} en ${seconds} s`);
  if (results.some((r) => r.status === "fail")) process.exit(1);
}
