import { FlatList, Icon, TextInput } from "@getpaseo/plugin/client/ui";
import { useMemo, useState } from "react";
import { Pressable, Text, View } from "react-native";
import type { WorkspaceImage } from "../shared/rpc";
import { IconButton, type Theme } from "./controls";
import { type GallerySort, SORT_LABELS, arrangeGallery } from "./gallery-view";
import { type Point, gridColumns } from "./geometry";
import { imageFacts } from "./image-stage";
import { Menu } from "./menu";
import { Preview, TILE_PREVIEW_EDGE } from "./preview";
import { StageMessage } from "./stage-message";
import { useLayoutSize } from "./zoomable-image";

const GAP = 8;
const MIN_TILE_WIDTH = 116;
const ROW_THUMBNAIL = { width: 52, height: 40 };
const SORTS = Object.keys(SORT_LABELS) as GallerySort[];

/** How the list was last looked at. Kept while the app runs, so that it reopens the same way. */
let lastView: { layout: "grid" | "list"; sort: GallerySort } = { layout: "grid", sort: "gallery" };

interface EntryProps {
  entry: WorkspaceImage;
  selected: boolean;
  theme: Theme;
  onSelect: () => void;
  onRemove: () => void;
}

function RemoveButton({ entry, theme, onRemove }: Pick<EntryProps, "entry" | "theme" | "onRemove">) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Remove ${entry.image.name} from the gallery`}
      onPress={onRemove}
      style={{ padding: 8 }}
    >
      <Icon name="X" size={14} color={theme.colors.foregroundMuted} />
    </Pressable>
  );
}

function ImageText({ entry, theme }: Pick<EntryProps, "entry" | "theme">) {
  return (
    <View style={{ flex: 1, minWidth: 0 }}>
      <Text numberOfLines={1} style={{ fontSize: 12, fontWeight: "600", color: theme.colors.foreground }}>
        {entry.image.name}
      </Text>
      <Text numberOfLines={1} style={{ fontSize: 11, color: theme.colors.foregroundMuted }}>
        {imageFacts(entry.image)}
      </Text>
    </View>
  );
}

function GalleryTile({ entry, selected, theme, onSelect, onRemove, width }: EntryProps & { width: number }) {
  const height = Math.round(width * 0.72);
  return (
    <View
      style={{
        width,
        overflow: "hidden",
        borderRadius: 8,
        borderWidth: 1,
        borderColor: selected ? theme.colors.accent : theme.colors.border,
        backgroundColor: theme.colors.surface1,
      }}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Show ${entry.image.name}`}
        accessibilityState={{ selected }}
        onPress={onSelect}
        style={{ height }}
      >
        <Preview image={entry.image} box={{ width, height }} maxEdge={TILE_PREVIEW_EDGE} theme={theme} compact />
      </Pressable>
      <View style={{ flexDirection: "row", alignItems: "center", paddingLeft: 8, paddingVertical: 3 }}>
        <ImageText entry={entry} theme={theme} />
        <RemoveButton entry={entry} theme={theme} onRemove={onRemove} />
      </View>
    </View>
  );
}

function GalleryRow({ entry, selected, theme, onSelect, onRemove }: EntryProps) {
  return (
    <View
      style={{
        flexDirection: "row",
        alignItems: "center",
        borderRadius: 8,
        borderWidth: 1,
        borderColor: selected ? theme.colors.accent : theme.colors.border,
        backgroundColor: theme.colors.surface1,
      }}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Show ${entry.image.name}`}
        accessibilityState={{ selected }}
        onPress={onSelect}
        style={{ flex: 1, minWidth: 0, flexDirection: "row", alignItems: "center", gap: 10, padding: 6 }}
      >
        <View style={{ ...ROW_THUMBNAIL, borderRadius: 5, overflow: "hidden", backgroundColor: theme.colors.surface0 }}>
          <Preview image={entry.image} box={ROW_THUMBNAIL} maxEdge={TILE_PREVIEW_EDGE} theme={theme} compact />
        </View>
        <ImageText entry={entry} theme={theme} />
      </Pressable>
      <RemoveButton entry={entry} theme={theme} onRemove={onRemove} />
    </View>
  );
}

function ScopeButton({
  label,
  selected,
  theme,
  onPress,
}: {
  label: string;
  selected: boolean;
  theme: Theme;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected }}
      onPress={onPress}
      style={{
        paddingVertical: 4,
        paddingHorizontal: 9,
        borderRadius: 6,
        backgroundColor: selected ? theme.colors.surface2 : "transparent",
      }}
    >
      <Text style={{ fontSize: 12, color: selected ? theme.colors.foreground : theme.colors.foregroundMuted }}>
        {label}
      </Text>
    </Pressable>
  );
}

export type GalleryScope = "chat" | "workspace";

export interface GalleryBrowserProps {
  entries: readonly WorkspaceImage[];
  selectedPath: string;
  theme: Theme;
  scope: GalleryScope;
  /** Left out when no other chat of the workspace has images. */
  onScopeChange?: (scope: GalleryScope) => void;
  onSelect: (entry: WorkspaceImage) => void;
  onRemove: (entry: WorkspaceImage) => void;
}

/** All images to pick from, as a grid or a list of previews, with search and sorting. */
export function GalleryBrowser({
  entries,
  selectedPath,
  theme,
  scope,
  onScopeChange,
  onSelect,
  onRemove,
}: GalleryBrowserProps) {
  const [view, setView] = useState(lastView);
  const [query, setQuery] = useState("");
  const [sortAnchor, setSortAnchor] = useState<Point | null>(null);
  const { size, onLayout } = useLayoutSize();
  const shown = useMemo(() => arrangeGallery(entries, { query, sort: view.sort }), [entries, query, view.sort]);
  const change = (next: Partial<typeof lastView>) => {
    lastView = { ...view, ...next };
    setView(lastView);
  };

  const grid = view.layout === "grid";
  const { columns, width } = grid
    ? gridColumns(size.width - GAP * 2, MIN_TILE_WIDTH, GAP)
    : { columns: 1, width: size.width };

  return (
    <View style={{ flex: 1 }} onLayout={onLayout}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 2, paddingTop: 8, paddingHorizontal: 8, zIndex: 5 }}>
        <TextInput
          accessibilityLabel="Search images"
          placeholder="Search images"
          placeholderTextColor={theme.colors.foregroundMuted}
          autoCapitalize="none"
          autoCorrect={false}
          value={query}
          onChangeText={setQuery}
          style={{
            flex: 1,
            minWidth: 0,
            paddingVertical: 6,
            paddingHorizontal: 9,
            borderRadius: 7,
            borderWidth: 1,
            borderColor: theme.colors.border,
            backgroundColor: theme.colors.surface1,
            fontSize: 13,
            color: theme.colors.foreground,
          }}
        />
        <IconButton
          icon="ArrowUpDown"
          label={`Sort: ${SORT_LABELS[view.sort]}`}
          theme={theme}
          onPressAt={setSortAnchor}
        />
        <IconButton
          icon={grid ? "List" : "LayoutGrid"}
          label={grid ? "Show as list" : "Show as grid"}
          theme={theme}
          onPress={() => change({ layout: grid ? "list" : "grid" })}
        />
      </View>
      {onScopeChange ? (
        <View style={{ flexDirection: "row", gap: 4, paddingTop: 6, paddingHorizontal: 8 }}>
          <ScopeButton
            label="This chat"
            selected={scope === "chat"}
            theme={theme}
            onPress={() => onScopeChange("chat")}
          />
          <ScopeButton
            label="All chats in this workspace"
            selected={scope === "workspace"}
            theme={theme}
            onPress={() => onScopeChange("workspace")}
          />
        </View>
      ) : null}
      {size.width === 0 ? null : shown.length === 0 ? (
        <StageMessage text={query ? `No image matches “${query}”.` : "No images."} theme={theme} />
      ) : (
        <FlatList
          // The number of columns of a mounted list cannot change.
          key={`${view.layout}-${columns}`}
          style={{ flex: 1 }}
          contentContainerStyle={{ gap: GAP, padding: GAP }}
          {...(columns > 1 ? { columnWrapperStyle: { gap: GAP } } : null)}
          numColumns={columns}
          data={shown}
          keyExtractor={(entry) => `${entry.agentId}\n${entry.image.path}`}
          keyboardShouldPersistTaps="handled"
          renderItem={({ item }) => {
            const props = {
              entry: item,
              selected: item.image.path === selectedPath,
              theme,
              onSelect: () => onSelect(item),
              onRemove: () => onRemove(item),
            };
            return grid ? <GalleryTile {...props} width={width} /> : <GalleryRow {...props} />;
          }}
        />
      )}
      <Menu
        anchor={sortAnchor}
        entries={SORTS.map((sort) => ({
          kind: "action",
          id: sort,
          label: SORT_LABELS[sort],
          icon: sort === view.sort ? "Check" : "Dot",
          onSelect: () => change({ sort }),
        }))}
        theme={theme}
        onClose={() => setSortAnchor(null)}
      />
    </View>
  );
}
