import { Icon } from "@getpaseo/plugin/client/ui";
import { useState } from "react";
import { type LayoutChangeEvent, Modal, Pressable, ScrollView, Text, View, useWindowDimensions } from "react-native";
import type { Theme } from "./controls";
import { type Point, type Size, placeInWindow } from "./geometry";
import { useEscapeGuard } from "./use-escape-guard";

export type MenuEntry =
  | { kind: "separator"; id: string }
  | {
      kind: "action";
      id: string;
      label: string;
      /** A Lucide icon name. */
      icon: string;
      /** Drawn in the danger colour, for actions that cannot be undone. */
      danger?: boolean;
      onSelect: () => void;
    };

type MenuAction = Extract<MenuEntry, { kind: "action" }>;

function MenuRow({ entry, theme, onPress }: { entry: MenuAction; theme: Theme; onPress: () => void }) {
  const [hovered, setHovered] = useState(false);
  const color = entry.danger ? theme.colors.statusDanger : theme.colors.foreground;
  return (
    <Pressable
      accessibilityRole="menuitem"
      accessibilityLabel={entry.label}
      onHoverIn={() => setHovered(true)}
      onHoverOut={() => setHovered(false)}
      onPress={onPress}
      style={{
        flexDirection: "row",
        alignItems: "center",
        gap: 10,
        paddingVertical: 7,
        paddingHorizontal: 10,
        borderRadius: 6,
        backgroundColor: hovered ? theme.colors.surface2 : "transparent",
      }}
    >
      <Icon name={entry.icon} size={15} color={entry.danger ? color : theme.colors.foregroundMuted} />
      <Text numberOfLines={1} style={{ flexShrink: 1, fontSize: 13, color }}>{entry.label}</Text>
    </Pressable>
  );
}

/** The menu's box and rows, without positioning. */
export function MenuList({
  entries,
  theme,
  maxHeight,
  onSelect,
}: {
  entries: readonly MenuEntry[];
  theme: Theme;
  /** A longer menu scrolls. */
  maxHeight: number;
  onSelect: (entry: MenuAction) => void;
}) {
  return (
    <View
      accessibilityRole="menu"
      style={{
        minWidth: 200,
        maxWidth: 360,
        maxHeight,
        borderRadius: 10,
        borderWidth: 1,
        borderColor: theme.colors.border,
        backgroundColor: theme.colors.surface1,
      }}
    >
      <ScrollView style={{ flexGrow: 0 }} contentContainerStyle={{ padding: 5 }}>
        {entries.map((entry) =>
          entry.kind === "separator" ? (
            <View
              key={entry.id}
              style={{ height: 1, marginVertical: 5, marginHorizontal: -5, backgroundColor: theme.colors.border }}
            />
          ) : (
            <MenuRow key={entry.id} entry={entry} theme={theme} onPress={() => onSelect(entry)} />
          ),
        )}
      </ScrollView>
    </View>
  );
}

/**
 * A popup menu at a point of the window, moved as far as needed to stay on screen. Pressing an
 * entry or anywhere outside closes it. `anchor` null means closed.
 */
export function Menu({
  anchor,
  entries,
  theme,
  onClose,
}: {
  anchor: Point | null;
  entries: readonly MenuEntry[];
  theme: Theme;
  onClose: () => void;
}) {
  const window = useWindowDimensions();
  const [size, setSize] = useState<Size | null>(null);
  useEscapeGuard(anchor !== null);
  if (!anchor) return null;

  const measure = (event: LayoutChangeEvent) => {
    const { width, height } = event.nativeEvent.layout;
    setSize((current) => (current?.width === width && current.height === height ? current : { width, height }));
  };
  const position = size ? placeInWindow(anchor, size, window) : anchor;

  return (
    <Modal visible transparent animationType="none" onRequestClose={onClose}>
      <Pressable accessibilityLabel="Close menu" onPress={onClose} style={{ flex: 1 }}>
        {/* Invisible for the one frame it takes to learn its size. */}
        <View
          onLayout={measure}
          style={{ position: "absolute", left: position.x, top: position.y, opacity: size ? 1 : 0 }}
        >
          <MenuList
            entries={entries}
            theme={theme}
            maxHeight={window.height - 16}
            onSelect={(entry) => {
              onClose();
              entry.onSelect();
            }}
          />
        </View>
      </Pressable>
    </Modal>
  );
}
