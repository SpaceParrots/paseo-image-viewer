import { Icon, ScrollView } from "@getpaseo/plugin/client/ui";
import { Pressable, Text, View } from "react-native";
import type { ImageRef } from "../shared/images";
import type { Theme } from "./controls";
import { imageFacts } from "./image-stage";

function GalleryRow({
  image,
  number,
  selected,
  theme,
  onSelect,
  onRemove,
}: {
  image: ImageRef;
  number: number;
  selected: boolean;
  theme: Theme;
  onSelect: () => void;
  onRemove: () => void;
}) {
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
        accessibilityLabel={`Show ${image.name}`}
        accessibilityState={{ selected }}
        onPress={onSelect}
        style={{ flex: 1, minWidth: 0, flexDirection: "row", alignItems: "center", gap: 10, padding: 10 }}
      >
        <Text
          style={{
            minWidth: 22,
            textAlign: "right",
            fontSize: 12,
            fontVariant: ["tabular-nums"],
            color: theme.colors.foregroundMuted,
          }}
        >
          {number}
        </Text>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text numberOfLines={1} style={{ fontSize: 13, fontWeight: "600", color: theme.colors.foreground }}>
            {image.name}
          </Text>
          <Text numberOfLines={1} style={{ fontSize: 11, color: theme.colors.foregroundMuted }}>
            {imageFacts(image)}
          </Text>
        </View>
      </Pressable>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Remove ${image.name} from the gallery`}
        onPress={onRemove}
        style={{ padding: 10 }}
      >
        <Icon name="X" size={15} color={theme.colors.foregroundMuted} />
      </Pressable>
    </View>
  );
}

/** Every image of the gallery as a list of cards: press one to jump to it, or remove it. */
export function GalleryList({
  images,
  selectedPath,
  theme,
  onSelect,
  onRemove,
}: {
  images: readonly ImageRef[];
  selectedPath: string;
  theme: Theme;
  onSelect: (image: ImageRef) => void;
  onRemove: (image: ImageRef) => void;
}) {
  return (
    <ScrollView style={{ flex: 1 }} contentContainerStyle={{ gap: 6, padding: 8 }}>
      {images.map((image, index) => (
        <GalleryRow
          key={image.path}
          image={image}
          number={index + 1}
          selected={image.path === selectedPath}
          theme={theme}
          onSelect={() => onSelect(image)}
          onRemove={() => onRemove(image)}
        />
      ))}
    </ScrollView>
  );
}
