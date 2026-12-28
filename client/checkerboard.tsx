import { Image, View } from "react-native";
import { imageExtension } from "../shared/images";

/** 16 × 16 pixels, two of the four squares filled with grey at 14% opacity: soft on any theme. */
const TILE =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAABAAAAAQAQMAAAAlPW0iAAAABlBMVEWAgICAgIDQZqtVAAAAAnRSTlMAJEqQKekAAAARSURBVHjaY/jPwIAVYRf9DwB+vw/xhw2f/QAAAABJRU5ErkJggg==";

const NEVER_TRANSPARENT = new Set(["jpg", "jpeg", "bmp"]);

/** Fills its parent, behind an image, so that transparent parts can be told from the background. */
export function Checkerboard({ path }: { path: string }) {
  if (NEVER_TRANSPARENT.has(imageExtension(path))) return null;
  return (
    // Set in by a pixel, so that rounding does not let it peek out around an opaque image.
    <View pointerEvents="none" style={{ position: "absolute", top: 1, left: 1, right: 1, bottom: 1 }}>
      <Image source={{ uri: TILE }} resizeMode="repeat" style={{ width: "100%", height: "100%" }} />
    </View>
  );
}
