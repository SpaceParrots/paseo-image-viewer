import { useRpc } from "@getpaseo/plugin/client";
import { useEffect, useMemo, useRef, useState } from "react";
import { ActivityIndicator, View } from "react-native";
import { type ImageRef, formatBytes } from "../shared/images";
import { imageVersionsRpc } from "../shared/rpc";
import { compareCandidates } from "./compare-candidates";
import { CompareView } from "./compare-view";
import type { Theme } from "./controls";
import { PinnableImage } from "./pinnable-image";
import { StageMessage } from "./stage-message";
import { StageButton } from "./stage-toolbar";
import { useImageUri } from "./use-image";

/** "1080 × 1350 · 1.2 MB", or only the file size when the pixel size is unknown. */
export function imageFacts(image: ImageRef): string {
  const size = formatBytes(image.bytes);
  return image.width && image.height ? `${image.width} × ${image.height} · ${size}` : size;
}

const NO_VERSIONS: readonly ImageRef[] = [];

/** The earlier versions of an image that the daemon has kept. */
function useVersions(image: ImageRef): readonly ImageRef[] {
  const load = useRpc(imageVersionsRpc);
  const loadRef = useRef(load);
  loadRef.current = load;
  const { path, modifiedAt } = image;
  const key = `${path}:${modifiedAt}`;
  const [found, setFound] = useState<{ key: string; versions: readonly ImageRef[] } | null>(null);
  useEffect(() => {
    let active = true;
    loadRef.current({ path }).then(
      ({ versions }) => {
        if (active) setFound({ key, versions });
      },
      // The image itself reports why it cannot be read; without versions there is just less to offer.
      () => {},
    );
    return () => {
      active = false;
    };
  }, [key, path]);
  return found?.key === key ? found.versions : NO_VERSIONS;
}

export interface ImageStageProps {
  image: ImageRef;
  /** The images `image` is shown among, in order; it can be compared with any of them. */
  neighbours: readonly ImageRef[];
  theme: Theme;
  /** The agent whose message box gets pinned notes; null means the chat that has focus. */
  agentId: string | null;
  comparing: boolean;
  onComparingChange: (comparing: boolean) => void;
  /** Called when a menu of this view opens or closes; keys then belong to the menu. */
  onMenuChange?: (open: boolean) => void;
  /** Turns to the next (1) or previous (-1) image; left out when there is only one. */
  onStep?: (direction: -1 | 1) => void;
  /** Called once pinned notes are in the message box. */
  onSent?: () => void;
}

/** The large view of one image: loads it, then hands it to the zoomable view or to the comparison. */
export function ImageStage({
  image,
  neighbours,
  theme,
  agentId,
  comparing,
  onComparingChange,
  onMenuChange,
  onStep,
  onSent,
}: ImageStageProps) {
  const state = useImageUri(image);
  const versions = useVersions(image);
  const candidates = useMemo(() => compareCandidates(image, versions, neighbours), [image, versions, neighbours]);
  const version = `${image.path}:${image.modifiedAt}`;
  const [undisplayable, setUndisplayable] = useState<string | null>(null);

  if (undisplayable === version) {
    return <StageMessage text={`This app cannot display ${image.name}.`} theme={theme} danger />;
  }
  if (state.status === "error") return <StageMessage text={state.message} theme={theme} danger />;
  if (comparing && candidates.length > 0) {
    return (
      <CompareView
        image={image}
        candidates={candidates}
        theme={theme}
        onClose={() => onComparingChange(false)}
        onMenuChange={onMenuChange}
      />
    );
  }
  if (state.status === "loading") {
    return (
      <View style={{ flex: 1, alignItems: "center", justifyContent: "center" }}>
        <ActivityIndicator color={theme.colors.foregroundMuted} />
      </View>
    );
  }
  // Keyed by file version so zoom, pan and pins start fresh for every image.
  return (
    <PinnableImage
      key={version}
      image={image}
      uri={state.uri}
      theme={theme}
      agentId={agentId}
      onError={() => setUndisplayable(version)}
      onSwipe={onStep}
      onSent={onSent}
      tools={
        candidates.length > 0 ? (
          <StageButton
            icon="SquareSplitHorizontal"
            label="Compare"
            theme={theme}
            onPress={() => onComparingChange(true)}
          />
        ) : null
      }
    />
  );
}
