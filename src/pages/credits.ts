import { el } from "../dom.ts";
import type { SourcesRegistry } from "../schema/registry.ts";
import { link, list, para, section, shell, sourceList } from "./layout.ts";

export function renderCredits(
  root: HTMLElement,
  registry: SourcesRegistry,
): void {
  const main = shell(root, "Crédits et licences");

  section(
    main,
    "Sources des données",
    para(
      "Toutes les valeurs affichées sur la carte viennent des sources ci-dessous. Chaque fait porte sa source, son année de référence et sa date de récupération. Les règles de vérification sont décrites dans la ",
      link("méthodologie", "methodologie.html"),
      ".",
    ),
    sourceList(registry, true),
  );

  section(
    main,
    "Fond de carte",
    para(
      "Les frontières viennent de ",
      link("Natural Earth", "https://www.naturalearthdata.com/"),
      " (échelle 50 m, domaine public), en vue par défaut. Le tracé de certaines frontières est contesté et ne reflète aucune position officielle. Les noms de pays en français sont ceux de Natural Earth.",
    ),
  );

  section(
    main,
    "Licences du projet",
    list([
      [
        el("strong", "Code : "),
        "licence ",
        link("MIT", "https://opensource.org/license/mit"),
        ".",
      ],
      [
        el("strong", "Données (fiches pays, dossier public/data) : "),
        "licence ",
        link(
          "CC BY-SA 4.0",
          "https://creativecommons.org/licenses/by-sa/4.0/deed.fr",
        ),
        ". Elle s'applique à notre compilation et aux données dérivées de V-Dem (régime politique), dont la licence impose le partage dans les mêmes conditions. Les données des autres sources gardent leurs propres conditions, indiquées ci-dessus ; citez toujours les sources.",
      ],
    ]),
    para(
      "Le code source et les données sont sur ",
      link("GitHub", "https://github.com/Shidofficiel/atlas-monde"),
      ".",
    ),
  );
}
