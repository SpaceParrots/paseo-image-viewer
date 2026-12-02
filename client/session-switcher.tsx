import { useAgent } from "@getpaseo/plugin/client";
import { ScrollView } from "@getpaseo/plugin/client/ui";
import { Pressable, Text } from "react-native";
import type { ViewerState } from "../shared/rpc";
import type { Theme } from "./controls";

type SessionEntry = ViewerState["sessions"][number];

function SessionPill({
  session,
  selected,
  theme,
  onPress,
}: {
  session: SessionEntry;
  selected: boolean;
  theme: Theme;
  onPress: () => void;
}) {
  // Images opened without a chat, as from the Files browser, have no agent behind them.
  const title = useAgent(session.agentId, (agent) => agent.title) ?? null;
  const label = title ?? (session.agentId.startsWith("workspace:") ? "Files" : "Untitled chat");
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Show the ${session.count} images of ${label}`}
      accessibilityState={{ selected }}
      onPress={onPress}
      style={{
        flexDirection: "row",
        alignItems: "center",
        gap: 6,
        maxWidth: 200,
        paddingVertical: 4,
        paddingHorizontal: 9,
        borderRadius: 999,
        borderWidth: 1,
        borderColor: selected ? theme.colors.accent : theme.colors.border,
        backgroundColor: theme.colors.surface1,
      }}
    >
      <Text
        numberOfLines={1}
        style={{ flexShrink: 1, fontSize: 12, color: selected ? theme.colors.foreground : theme.colors.foregroundMuted }}
      >
        {label}
      </Text>
      <Text style={{ fontSize: 11, fontVariant: ["tabular-nums"], color: theme.colors.foregroundMuted }}>
        {session.count}
      </Text>
    </Pressable>
  );
}

/**
 * The sessions of the workspace that have images, as a row of pills. The panel follows the chat
 * that is being worked in; this is how to look at the gallery of another one. Renders nothing
 * while there is no other gallery to switch to.
 */
export function SessionSwitcher({
  sessions,
  currentAgentId,
  theme,
  onSelect,
}: {
  sessions: readonly SessionEntry[];
  currentAgentId: string | null;
  theme: Theme;
  onSelect: (agentId: string) => void;
}) {
  if (!sessions.some((session) => session.agentId !== currentAgentId)) return null;
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      style={{ flexGrow: 0, borderBottomWidth: 1, borderBottomColor: theme.colors.border }}
      contentContainerStyle={{ gap: 6, paddingVertical: 6, paddingHorizontal: 8 }}
    >
      {sessions.map((session) => (
        <SessionPill
          key={session.agentId}
          session={session}
          selected={session.agentId === currentAgentId}
          theme={theme}
          onPress={() => onSelect(session.agentId)}
        />
      ))}
    </ScrollView>
  );
}
