import type { Absent } from "../schema/profile.ts";

/** Ce que dit la fiche quand un chiffre manque : la raison sourcée, et la dernière année connue. */
export function absentSentence(absent: Absent): string {
  const sentence = `Donnée récente indisponible : ${absent.reason}.`;
  return absent.lastYear === undefined
    ? sentence
    : `${sentence} Dernière année connue : ${absent.lastYear}.`;
}

/**
 * Le total d'un déclarant de l'ONU peut couvrir plus que le pays (« France, Monaco »). On redit
 * le nom de groupe tel que l'ONU l'écrit, sans le traduire ni en déduire un périmètre.
 */
export function reporterNoteText(note: string): string {
  return `Ce total est celui du groupe « ${note} », tel que l'ONU le déclare : il peut compter d'autres territoires que ce pays.`;
}
