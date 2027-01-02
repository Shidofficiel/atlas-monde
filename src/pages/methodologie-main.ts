import registry from "../../data/sources.json" with { type: "json" };
import { sourcesRegistry } from "../schema/registry.ts";
import { renderMethodologie } from "./methodologie.ts";

const root = document.querySelector<HTMLElement>("#app");
if (root) renderMethodologie(root, sourcesRegistry.parse(registry));
