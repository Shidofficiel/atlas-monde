import { formatPercent } from "../panel/format.ts";
import type { CountryProfile } from "../schema/profile.ts";

const SECTOR_PHRASES = {
  agri: "l'agriculture représente",
  industry: "l'industrie représente",
  services: "les services représentent",
} as const;

/** Gabarit fixe rempli avec les données : jamais de texte libre. */
export function specialtyText(profile: CountryProfile): string {
  const { topExports, sectorShares } = profile.economy;
  const products = topExports.items
    .map((i) => `${i.labelFr} (HS${i.code}, ${formatPercent(i.sharePct)})`)
    .join(", ");
  const [key, share] = (
    Object.keys(SECTOR_PHRASES) as (keyof typeof SECTOR_PHRASES)[]
  )
    .map((k) => [k, sectorShares[k]] as const)
    .reduce((a, b) => (b[1].value > a[1].value ? b : a));
  return `Premières exportations : ${products} ; ${SECTOR_PHRASES[key]} ${formatPercent(share.value)} du PIB.`;
}
