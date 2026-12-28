import { Icon } from "@getpaseo/plugin/client/ui";
import type { ReactNode } from "react";
import { Pressable, Text, View } from "react-native";
import type { Theme } from "./controls";
import type { Zoom } from "./use-zoom";

/** A button of the bar at the bottom of a large view. `active` marks a mode that is switched on. */
export function StageButton({
  icon,
  label,
  theme,
  active = false,
  onPress,
}: {
  icon: string;
  label: string;
  theme: Theme;
  active?: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected: active }}
      onPress={onPress}
      style={{ padding: 8, borderRadius: 6, backgroundColor: active ? theme.colors.accent : "transparent" }}
    >
      <Icon name={icon} size={16} color={active ? theme.colors.accentForeground : theme.colors.foreground} />
    </Pressable>
  );
}

/** The bar at the bottom of a large view: zoom, then whatever else the view offers. */
export function StageToolbar({ zoom, theme, children }: { zoom: Zoom; theme: Theme; children?: ReactNode }) {
  return (
    <View
      style={{
        position: "absolute",
        bottom: 12,
        alignSelf: "center",
        flexDirection: "row",
        alignItems: "center",
        gap: 2,
        paddingHorizontal: 6,
        borderRadius: 10,
        borderWidth: 1,
        borderColor: theme.colors.border,
        backgroundColor: theme.colors.surface1,
      }}
    >
      <StageButton icon="ZoomOut" label="Zoom out" theme={theme} onPress={zoom.zoomOut} />
      <Text
        style={{
          minWidth: 44,
          textAlign: "center",
          fontSize: 12,
          fontVariant: ["tabular-nums"],
          color: theme.colors.foregroundMuted,
        }}
      >
        {Math.round(zoom.scale * 100)}%
      </Text>
      <StageButton icon="ZoomIn" label="Zoom in" theme={theme} onPress={zoom.zoomIn} />
      <StageButton icon="Maximize" label="Fit to view" theme={theme} onPress={zoom.fit} />
      <StageButton icon="Scan" label="Actual size" theme={theme} onPress={zoom.actualSize} />
      {children ? (
        <>
          <View style={{ width: 1, height: 18, marginHorizontal: 4, backgroundColor: theme.colors.border }} />
          {children}
        </>
      ) : null}
    </View>
  );
}
