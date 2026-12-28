import { useEffect } from "react";
import { guardEscape } from "./web";

/** Keeps Escape from also stopping the running agent while `open`. Every modal here needs it. */
export function useEscapeGuard(open = true): void {
  useEffect(() => (open ? guardEscape() : undefined), [open]);
}
