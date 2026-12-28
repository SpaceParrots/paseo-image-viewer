import { useEffect, useMemo, useState } from "react";
import { Image } from "react-native";
import type { ImageRef } from "../shared/images";
import type { Size } from "./geometry";

const NO_SIZE: Size = { width: 0, height: 0 };

export interface NaturalSize {
  /** Zero until it is known. */
  size: Size;
  /** False when the image has no pixel size, as with some SVGs, and `size` is made up. */
  real: boolean;
}

/** Pixel size from the daemon when the header had it, else measured from the loaded image. */
export function useNaturalSize(image: ImageRef, uri: string | null): NaturalSize {
  const known = useMemo(
    () => (image.width && image.height ? { size: { width: image.width, height: image.height }, real: true } : null),
    [image.width, image.height],
  );
  const [measured, setMeasured] = useState<NaturalSize>({ size: NO_SIZE, real: false });

  useEffect(() => {
    if (known || uri === null) return;
    let active = true;
    // SVGs without intrinsic size report nothing; fall back to a square that fits the view.
    const guess = { size: { width: 1024, height: 1024 }, real: false };
    Image.getSize(
      uri,
      (width, height) => {
        if (active) setMeasured(width > 0 && height > 0 ? { size: { width, height }, real: true } : guess);
      },
      () => {
        if (active) setMeasured(guess);
      },
    );
    return () => {
      active = false;
    };
  }, [known, uri]);

  return known ?? measured;
}
