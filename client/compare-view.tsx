import { Icon } from "@getpaseo/plugin/client/ui";
import { useEffect, useMemo, useRef, useState } from "react";
import { ActivityIndicator, Image, PanResponder, Pressable, Text, View } from "react-native";
import type { ImageRef } from "../shared/images";
import { Checkerboard } from "./checkerboard";
import type { CompareCandidate } from "./compare-candidates";
import { IconButton, type Theme, WithTooltip } from "./controls";
import type { Point, Size } from "./geometry";
import { Menu } from "./menu";
import { StageMessage } from "./stage-message";
import { StageToolbar } from "./stage-toolbar";
import { type ImageUriState, useImageUri } from "./use-image";
import { useNaturalSize } from "./use-natural-size";
import { type Zoom, useZoom } from "./use-zoom";
import { useLayoutSize, useWheelZoom } from "./zoomable-image";

type CompareMode = "slider" | "side" | "overlay";

const MODES: readonly { mode: CompareMode; icon: string; label: string }[] = [
  { mode: "slider", icon: "SquareSplitHorizontal", label: "Slider" },
  { mode: "side", icon: "Columns2", label: "Side by side" },
  { mode: "overlay", icon: "Blend", label: "Overlay" },
];

const clampFraction = (value: number) => Math.max(0, Math.min(1, value));

/** A fraction from 0 to 1 that a drag over `width` pixels changes. Spread the handlers on the handle. */
function useDragFraction(width: number) {
  const [fraction, setFraction] = useState(0.5);
  const latest = useRef({ fraction, width });
  latest.current = { fraction, width };
  const handlers = useMemo(() => {
    let start = 0;
    return PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: () => {
        start = latest.current.fraction;
      },
      onPanResponderMove: (_event, { dx }) => {
        if (latest.current.width > 0) setFraction(clampFraction(start + dx / latest.current.width));
      },
    }).panHandlers;
  }, []);
  return { fraction, handlers };
}

/** One of the two images, centred in a pane of `pane` pixels and moved with the shared zoom. */
function Layer({
  image,
  uri,
  size,
  pane,
  zoom,
  onError,
}: {
  image: ImageRef;
  uri: string;
  /** Both images are drawn at the size of the newer one, so that the same spots line up. */
  size: Size;
  pane: Size;
  zoom: Zoom;
  onError: () => void;
}) {
  const width = size.width * zoom.scale;
  const height = size.height * zoom.scale;
  return (
    <View
      style={{
        position: "absolute",
        left: (pane.width - width) / 2 + zoom.offset.x,
        top: (pane.height - height) / 2 + zoom.offset.y,
        width,
        height,
      }}
    >
      <Checkerboard path={image.path} />
      <Image
        source={{ uri }}
        accessibilityLabel={image.name}
        resizeMode="contain"
        onError={onError}
        style={{ width: "100%", height: "100%" }}
      />
    </View>
  );
}

function Label({ text, side, theme }: { text: string; side: "left" | "right"; theme: Theme }) {
  return (
    <View
      pointerEvents="none"
      style={{
        position: "absolute",
        top: 8,
        ...(side === "left" ? { left: 8 } : { right: 8 }),
        paddingVertical: 3,
        paddingHorizontal: 7,
        borderRadius: 6,
        backgroundColor: theme.colors.surface1,
      }}
    >
      <Text style={{ fontSize: 11, fontWeight: "600", color: theme.colors.foregroundMuted }}>{text}</Text>
    </View>
  );
}

const OVERLAY_TRACK = 180;

function Panes({
  before,
  after,
  uris,
  mode,
  theme,
  onError,
}: {
  before: ImageRef;
  after: ImageRef;
  uris: { before: string; after: string };
  mode: CompareMode;
  theme: Theme;
  onError: (image: ImageRef) => void;
}) {
  const { size: container, onLayout } = useLayoutSize();
  const size = useNaturalSize(after, uris.after).size;
  const paneWidth = mode === "side" ? container.width / 2 : container.width;
  const pane = useMemo(() => ({ width: paneWidth, height: container.height }), [paneWidth, container.height]);
  const zoom = useZoom(size, pane);
  const viewRef = useRef<View>(null);
  useWheelZoom(viewRef, zoom);
  const divider = useDragFraction(container.width);
  const blend = useDragFraction(OVERLAY_TRACK);

  const split = mode === "side" ? pane.width : container.width * divider.fraction;
  const layer = (which: "before" | "after") => {
    const image = which === "before" ? before : after;
    return (
      <Layer
        image={image}
        uri={uris[which]}
        size={size}
        pane={pane}
        zoom={zoom}
        onError={() => onError(image)}
      />
    );
  };
  const clip = { position: "absolute", top: 0, bottom: 0, overflow: "hidden" } as const;
  const ready = size.width > 0 && container.width > 0;

  return (
    <View style={{ flex: 1 }}>
      <View ref={viewRef} onLayout={onLayout} {...zoom.panHandlers} style={{ flex: 1, overflow: "hidden" }}>
        {!ready ? null : mode === "overlay" ? (
          <View pointerEvents="none" style={{ ...clip, left: 0, right: 0 }}>
            {layer("before")}
            <View style={{ ...clip, left: 0, right: 0, opacity: blend.fraction }}>{layer("after")}</View>
          </View>
        ) : (
          <>
            <View pointerEvents="none" style={{ ...clip, left: 0, width: split }}>
              {layer("before")}
            </View>
            <View pointerEvents="none" style={{ ...clip, left: split, right: 0 }}>
              {/* In the slider both layers share one pane, so the right one is moved back by the split. */}
              <View style={{ ...clip, left: mode === "side" ? 0 : -split, width: pane.width }}>{layer("after")}</View>
            </View>
          </>
        )}
      </View>
      <Label text="Before" side="left" theme={theme} />
      <Label text="After" side="right" theme={theme} />
      {ready && mode === "side" ? (
        <View
          pointerEvents="none"
          style={{ position: "absolute", top: 0, bottom: 0, left: split, width: 1, backgroundColor: theme.colors.border }}
        />
      ) : null}
      {ready && mode === "slider" ? (
        <View
          {...divider.handlers}
          accessibilityLabel="Drag to compare"
          style={{ position: "absolute", top: 0, bottom: 0, left: split - 22, width: 44, alignItems: "center", justifyContent: "center" }}
        >
          <View
            pointerEvents="none"
            style={{ position: "absolute", top: 0, bottom: 0, width: 2, backgroundColor: theme.colors.accent }}
          />
          <View
            pointerEvents="none"
            style={{
              width: 30,
              height: 30,
              borderRadius: 15,
              alignItems: "center",
              justifyContent: "center",
              backgroundColor: theme.colors.accent,
            }}
          >
            <Icon name="MoveHorizontal" size={16} color={theme.colors.accentForeground} />
          </View>
        </View>
      ) : null}
      {mode === "overlay" ? (
        <View
          {...blend.handlers}
          accessibilityLabel="Drag to fade between before and after"
          style={{ position: "absolute", bottom: 58, alignSelf: "center", width: OVERLAY_TRACK + 24, height: 28, justifyContent: "center" }}
        >
          <View
            pointerEvents="none"
            style={{ height: 4, marginHorizontal: 12, borderRadius: 2, backgroundColor: theme.colors.border }}
          />
          <View
            pointerEvents="none"
            style={{
              position: "absolute",
              left: 2 + blend.fraction * OVERLAY_TRACK,
              width: 20,
              height: 20,
              borderRadius: 10,
              borderWidth: 2,
              borderColor: theme.colors.accentForeground,
              backgroundColor: theme.colors.accent,
            }}
          />
        </View>
      ) : null}
      <StageToolbar zoom={zoom} theme={theme} />
    </View>
  );
}

function firstError(...states: ImageUriState[]): string | null {
  for (const state of states) if (state.status === "error") return state.message;
  return null;
}

/** Two images over or beside each other, zoomed and moved as one. */
export function CompareView({
  image,
  candidates,
  theme,
  onClose,
  onMenuChange,
}: {
  /** The "after" side. */
  image: ImageRef;
  /** What can be the "before" side, best guess first. Not empty. */
  candidates: readonly CompareCandidate[];
  theme: Theme;
  onClose: () => void;
  /** Called when the menu to choose from opens or closes. */
  onMenuChange?: (open: boolean) => void;
}) {
  const [mode, setMode] = useState<CompareMode>("slider");
  const [chosenId, setChosenId] = useState<string | null>(null);
  const [menuAnchor, setMenuAnchor] = useState<Point | null>(null);
  const menuOpen = menuAnchor !== null;
  useEffect(() => {
    if (!menuOpen) return;
    onMenuChange?.(true);
    return () => onMenuChange?.(false);
  }, [menuOpen, onMenuChange]);
  const [undisplayable, setUndisplayable] = useState<string | null>(null);
  const chosen = candidates.find((candidate) => candidate.id === chosenId) ?? candidates[0];
  const before = useImageUri(chosen.image);
  const after = useImageUri(image);
  const failed = undisplayable === chosen.image.path || undisplayable === image.path;
  const error = failed ? "This app cannot display one of these images." : firstError(before, after);

  return (
    <View style={{ flex: 1 }}>
      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          gap: 4,
          paddingVertical: 4,
          paddingHorizontal: 8,
          borderBottomWidth: 1,
          borderBottomColor: theme.colors.border,
          zIndex: 5,
        }}
      >
        <WithTooltip
          tooltip="Choose what to compare with"
          accessibilityLabel={`Compared with ${chosen.label}. Choose another image`}
          theme={theme}
          onPressAt={setMenuAnchor}
          wrapperStyle={{ flex: 1, minWidth: 0 }}
          style={{ flexDirection: "row", alignItems: "center", gap: 6, paddingVertical: 6, paddingHorizontal: 4 }}
        >
          <Text numberOfLines={1} style={{ flexShrink: 1, fontSize: 12, color: theme.colors.foreground }}>
            {chosen.label}
          </Text>
          <Icon name="ChevronDown" size={14} color={theme.colors.foregroundMuted} />
        </WithTooltip>
        {MODES.map((entry) => (
          <Pressable
            key={entry.mode}
            accessibilityRole="button"
            accessibilityLabel={entry.label}
            accessibilityState={{ selected: mode === entry.mode }}
            onPress={() => setMode(entry.mode)}
            style={{
              padding: 7,
              borderRadius: 6,
              backgroundColor: mode === entry.mode ? theme.colors.surface2 : "transparent",
            }}
          >
            <Icon
              name={entry.icon}
              size={16}
              color={mode === entry.mode ? theme.colors.foreground : theme.colors.foregroundMuted}
            />
          </Pressable>
        ))}
        <IconButton icon="X" label="Stop comparing" theme={theme} onPress={onClose} />
      </View>
      {error !== null ? (
        <StageMessage text={error} theme={theme} danger />
      ) : before.status === "ready" && after.status === "ready" ? (
        <Panes
          // Zoom and pan start fresh for another pair of images, and for panes of another width.
          key={`${chosen.id}\n${image.path}\n${image.modifiedAt}\n${mode === "side"}`}
          before={chosen.image}
          after={image}
          uris={{ before: before.uri, after: after.uri }}
          mode={mode}
          theme={theme}
          onError={(broken) => setUndisplayable(broken.path)}
        />
      ) : (
        <View style={{ flex: 1, alignItems: "center", justifyContent: "center" }}>
          <ActivityIndicator color={theme.colors.foregroundMuted} />
        </View>
      )}
      <Menu
        anchor={menuAnchor}
        entries={candidates.map((candidate) => ({
          kind: "action",
          id: candidate.id,
          label: candidate.label,
          icon: candidate.id === chosen.id ? "Check" : "Image",
          onSelect: () => setChosenId(candidate.id),
        }))}
        theme={theme}
        onClose={() => setMenuAnchor(null)}
      />
    </View>
  );
}
