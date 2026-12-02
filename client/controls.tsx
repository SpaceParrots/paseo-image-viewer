import type { PluginHostProps } from "@getpaseo/plugin/client";
import { Icon } from "@getpaseo/plugin/client/ui";
import { type ReactNode, useEffect, useMemo, useRef, useState } from "react";
import { type DimensionValue, Platform, Pressable, type StyleProp, Text, View, type ViewStyle } from "react-native";
import type { Point } from "./geometry";

export type Theme = PluginHostProps["theme"];

const TOOLTIP_DELAY_MS = 350;

/** Hover state that turns on after a short rest, for tooltips. Spread `handlers` on a Pressable. */
export function useDelayedHover(delayMs = TOOLTIP_DELAY_MS) {
  const [hovered, setHovered] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const handlers = useMemo(() => {
    const cancel = () => {
      if (timer.current !== null) clearTimeout(timer.current);
      timer.current = null;
    };
    return {
      onHoverIn: () => {
        cancel();
        timer.current = setTimeout(() => setHovered(true), delayMs);
      },
      onHoverOut: () => {
        cancel();
        setHovered(false);
      },
    };
  }, [delayMs]);

  useEffect(() => handlers.onHoverOut, [handlers]);
  return { hovered, handlers };
}

/**
 * The tooltip itself. It hangs below its parent, which must be the hovered element's wrapper,
 * and lines up with the parent's left or right edge.
 */
export function TooltipBubble({ label, theme, align }: { label: string; theme: Theme; align: "left" | "right" }) {
  return (
    <View
      pointerEvents="none"
      style={{
        position: "absolute",
        top: "100%",
        marginTop: 6,
        ...(align === "left" ? { left: 0 } : { right: 0 }),
        // Without this the bubble is squeezed to the width of the button it belongs to. Only
        // browsers know the value, and only they have a pointer that can hover.
        ...(Platform.OS === "web" ? { width: "max-content" as DimensionValue } : null),
        maxWidth: 320,
        zIndex: 20,
        paddingVertical: 5,
        paddingHorizontal: 8,
        borderRadius: 6,
        borderWidth: 1,
        borderColor: theme.colors.border,
        backgroundColor: theme.colors.surface2,
      }}
    >
      <Text style={{ fontSize: 12, lineHeight: 16, color: theme.colors.foreground }}>{label}</Text>
    </View>
  );
}

/**
 * An area that shows a tooltip while the pointer rests on it. Give it `onPress` for a plain
 * button, or `onPressAt` for a button that opens a menu below itself.
 */
export function WithTooltip({
  tooltip,
  theme,
  align = "left",
  accessibilityLabel,
  disabled = false,
  style,
  wrapperStyle,
  onPress,
  onPressAt,
  children,
}: {
  tooltip: string;
  theme: Theme;
  align?: "left" | "right";
  accessibilityLabel: string;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
  wrapperStyle?: StyleProp<ViewStyle>;
  onPress?: () => void;
  /** Receives the point just below the bottom-left corner of the area, in window coordinates. */
  onPressAt?: (anchor: Point) => void;
  children: ReactNode;
}) {
  const { hovered, handlers } = useDelayedHover();
  const ref = useRef<View>(null);

  const press = () => {
    handlers.onHoverOut();
    onPress?.();
    if (onPressAt) ref.current?.measureInWindow((x, y, _width, height) => onPressAt({ x, y: y + height + 4 }));
  };
  const pressable = Boolean(onPress ?? onPressAt);

  return (
    <View style={[{ zIndex: hovered ? 20 : 0 }, wrapperStyle]}>
      <Pressable
        ref={ref}
        {...handlers}
        accessibilityRole={pressable ? "button" : undefined}
        accessibilityLabel={accessibilityLabel}
        accessibilityState={{ disabled }}
        disabled={disabled}
        onPress={pressable ? press : undefined}
        style={[{ opacity: disabled ? 0.35 : 1 }, style]}
      >
        {children}
      </Pressable>
      {hovered ? <TooltipBubble label={tooltip} theme={theme} align={align} /> : null}
    </View>
  );
}

/** A small icon-only button. Its label is both the accessibility name and the tooltip. */
export function IconButton({
  icon,
  label,
  theme,
  align = "right",
  disabled = false,
  onPress,
  onPressAt,
}: {
  icon: string;
  label: string;
  theme: Theme;
  align?: "left" | "right";
  disabled?: boolean;
  onPress?: () => void;
  onPressAt?: (anchor: Point) => void;
}) {
  return (
    <WithTooltip
      tooltip={label}
      accessibilityLabel={label}
      theme={theme}
      align={align}
      disabled={disabled}
      onPress={onPress}
      onPressAt={onPressAt}
      style={{ padding: 7, borderRadius: 6 }}
    >
      <Icon name={icon} size={16} color={theme.colors.foregroundMuted} />
    </WithTooltip>
  );
}
