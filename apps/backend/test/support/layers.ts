import { dirname, normalize } from "node:path/posix";
import { importsOf, sourceFilesIn } from "./imports";

const layers = ["routes", "controllers", "services", "repositories"] as const;
type Layer = (typeof layers)[number];

const sharedModules: Record<Layer, { typeOnly: string[]; any: string[] }> = {
  routes: { typeOnly: [], any: [] },
  controllers: { typeOnly: ["auth", "config"], any: [] },
  services: { typeOnly: [], any: [] },
  repositories: { typeOnly: [], any: ["db", "generated"] },
};

const expressLayers: Layer[] = ["services", "repositories"];

function layerOf(file: string): Layer | undefined {
  return layers.find((layer) => file.startsWith(`${layer}/`));
}

function moduleOf(file: string, specifier: string): string {
  const target = normalize(`${dirname(file)}/${specifier}`);
  return target.split("/")[0]!.replace(/\.(ts|js)$/, "");
}

export function findLayerViolations(srcDir: string): string[] {
  const violations: string[] = [];
  for (const file of sourceFilesIn(srcDir)) {
    const layer = layerOf(file);
    if (!layer) continue;
    const below = layers[layers.indexOf(layer) + 1];

    for (const { specifier, typeOnly } of importsOf(srcDir, file)) {
      if (specifier === "express" && expressLayers.includes(layer)) {
        violations.push(`${file} -> express`);
        continue;
      }
      if (!specifier.startsWith(".")) continue;

      const target = moduleOf(file, specifier);
      const isLayer = (layers as readonly string[]).includes(target);
      const permitted = isLayer
        ? target === layer || target === below
        : sharedModules[layer].any.includes(target) || (typeOnly && sharedModules[layer].typeOnly.includes(target));
      if (!permitted) violations.push(`${file} -> ${target}`);
    }
  }
  return violations.sort();
}
