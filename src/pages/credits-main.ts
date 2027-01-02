import registry from "../../data/sources.json" with { type: "json" };
import { sourcesRegistry } from "../schema/registry.ts";
import { renderCredits } from "./credits.ts";

const root = document.querySelector<HTMLElement>("#app");
if (root) renderCredits(root, sourcesRegistry.parse(registry));
