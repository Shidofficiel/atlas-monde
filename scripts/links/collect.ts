import { execFileSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

/** Un JSON lu, avec le nom court sous lequel le rapport le cite. */
type JsonFile = { label: string; text: string };

const REGISTRY = "data/sources.json";
const FICHES_DIR = "public/data/countries";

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

/** Liens affichés à l'utilisateur (`*Url` sauf `queryUrl`), regroupés par URL avec les fichiers qui les citent. */
function urlsOf(files: Iterable<JsonFile>): Map<string, string[]> {
  const urls = new Map<string, string[]>();
  for (const { label, text } of files) {
    walk(JSON.parse(text), (url) => {
      const cited = urls.get(url) ?? [];
      if (!cited.includes(label)) cited.push(label);
      urls.set(url, cited);
    });
  }
  return urls;
}

const isFiche = (name: string) =>
  name.endsWith(".json") && name !== "index.json";

function diskFiles(root: string): JsonFile[] {
  const read = (path: string, label: string): JsonFile => ({
    label,
    text: readFileSync(join(root, path), "utf8"),
  });
  const files = [read(REGISTRY, "sources.json")];
  if (existsSync(join(root, FICHES_DIR))) {
    for (const name of readdirSync(join(root, FICHES_DIR)).sort()) {
      if (isFiche(name)) files.push(read(`${FICHES_DIR}/${name}`, name));
    }
  }
  return files;
}

/** Sans `GIT_DIR` et consorts (exportés par les hooks git) : `-C root` doit désigner le dépôt lu. */
const gitEnv = Object.fromEntries(
  Object.entries(process.env).filter(([name]) => !name.startsWith("GIT_")),
);

/** Les mêmes fichiers tels qu'ils étaient à `ref` (un fichier absent à `ref` est simplement omis). */
function gitFiles(root: string, ref: string): JsonFile[] {
  const git = (...args: string[]) =>
    execFileSync("git", ["-C", root, ...args], {
      encoding: "utf8",
      env: gitEnv,
      maxBuffer: 64 * 1024 * 1024,
      stdio: ["ignore", "pipe", "pipe"],
    });
  try {
    const paths = git(
      "ls-tree",
      "-r",
      "--name-only",
      ref,
      "--",
      REGISTRY,
      FICHES_DIR,
    )
      .split("\n")
      .filter((p) => p === REGISTRY || isFiche(p.slice(FICHES_DIR.length + 1)));
    return paths.map((path) => ({
      label: path.slice(path.lastIndexOf("/") + 1),
      text: git("show", `${ref}:${path}`),
    }));
  } catch {
    throw new Error(`référence git introuvable ou illisible : ${ref}`);
  }
}

/** Tous les liens affichés du registre et des fiches, sans doublon. */
export function collectUrls(root: string): Map<string, string[]> {
  return urlsOf(diskFiles(root));
}

/** Les liens absents de `ref` : ceux d'une fiche ou d'une source ajoutée ou modifiée. */
export function collectNewUrls(
  root: string,
  ref: string,
): Map<string, string[]> {
  const before = urlsOf(gitFiles(root, ref));
  return new Map([...collectUrls(root)].filter(([url]) => !before.has(url)));
}
