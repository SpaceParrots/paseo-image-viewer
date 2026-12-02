import type { PaseoApi } from "@getpaseo/client";
import { IMAGE_ROW_KIND, IMAGE_ROW_VERSION, type ImageRef, type ImageRow } from "../shared/images";

/**
 * Adds an image row to an agent's chat. The row belongs to this plugin, so no other plugin's
 * timeline transformer sees or replaces it. Appending again with the same `id` replaces the row.
 */
export async function appendImageRow(paseo: PaseoApi, agentId: string, id: string, row: ImageRow) {
  await paseo.agents.ref(agentId).timeline.append({
    type: "plugin",
    id,
    kind: IMAGE_ROW_KIND,
    version: IMAGE_ROW_VERSION,
    data: row,
  });
}

/** Remembers which versions of which files each agent's chat already shows. */
export interface ShownImages {
  mark(agentId: string, image: ImageRef): void;
  has(agentId: string, image: ImageRef): boolean;
  forget(agentId: string): void;
}

export function createShownImages(): ShownImages {
  const byAgent = new Map<string, Set<string>>();
  const key = (image: ImageRef) => `${image.path}\n${image.modifiedAt}`;
  return {
    mark(agentId, image) {
      const shown = byAgent.get(agentId) ?? new Set<string>();
      shown.add(key(image));
      byAgent.set(agentId, shown);
    },
    has: (agentId, image) => byAgent.get(agentId)?.has(key(image)) ?? false,
    forget(agentId) {
      byAgent.delete(agentId);
    },
  };
}
