import { TextInput } from "@getpaseo/plugin/client/ui";
import { type ReactNode, useState } from "react";
import { Modal, Pressable, Text, View } from "react-native";
import type { Theme } from "./controls";
import { useEscapeGuard } from "./use-escape-guard";

function DialogButton({
  label,
  theme,
  tone = "plain",
  onPress,
}: {
  label: string;
  theme: Theme;
  tone?: "plain" | "primary" | "danger";
  onPress: () => void;
}) {
  const background = { plain: theme.colors.surface2, primary: theme.colors.accent, danger: theme.colors.statusDanger };
  const foreground = {
    plain: theme.colors.foreground,
    primary: theme.colors.accentForeground,
    danger: theme.colors.accentForeground,
  };
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={{ paddingVertical: 8, paddingHorizontal: 14, borderRadius: 8, backgroundColor: background[tone] }}
    >
      <Text style={{ fontSize: 13, fontWeight: "600", color: foreground[tone] }}>{label}</Text>
    </Pressable>
  );
}

/** A small centred card over a dimmed window. Pressing outside cancels. */
function Dialog({
  title,
  theme,
  onCancel,
  children,
  actions,
}: {
  title: string;
  theme: Theme;
  onCancel: () => void;
  children: ReactNode;
  actions: ReactNode;
}) {
  useEscapeGuard();
  return (
    <Modal visible transparent animationType="fade" onRequestClose={onCancel}>
      <Pressable
        accessibilityLabel="Cancel"
        onPress={onCancel}
        style={{ flex: 1, alignItems: "center", justifyContent: "center", padding: 24, backgroundColor: "#00000088" }}
      >
        {/* A Pressable without a handler, so presses inside the card do not reach the backdrop. */}
        <Pressable
          accessibilityRole="none"
          style={{
            width: "100%",
            maxWidth: 400,
            gap: 14,
            padding: 18,
            borderRadius: 12,
            borderWidth: 1,
            borderColor: theme.colors.border,
            backgroundColor: theme.colors.surface1,
          }}
        >
          <Text style={{ fontSize: 15, fontWeight: "600", color: theme.colors.foreground }}>{title}</Text>
          {children}
          <View style={{ flexDirection: "row", justifyContent: "flex-end", gap: 8 }}>{actions}</View>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

export function ConfirmDialog({
  title,
  message,
  confirmLabel,
  theme,
  onConfirm,
  onCancel,
}: {
  title: string;
  message: string;
  confirmLabel: string;
  theme: Theme;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  return (
    <Dialog
      title={title}
      theme={theme}
      onCancel={onCancel}
      actions={
        <>
          <DialogButton label="Cancel" theme={theme} onPress={onCancel} />
          <DialogButton label={confirmLabel} theme={theme} tone="danger" onPress={onConfirm} />
        </>
      }
    >
      <Text style={{ fontSize: 13, lineHeight: 19, color: theme.colors.foregroundMuted }}>{message}</Text>
    </Dialog>
  );
}

/** Asks for a new file name, starting from the current one. */
export function RenameDialog({
  currentName,
  theme,
  onSubmit,
  onCancel,
}: {
  currentName: string;
  theme: Theme;
  onSubmit: (name: string) => void;
  onCancel: () => void;
}) {
  const [name, setName] = useState(currentName);
  const trimmed = name.trim();
  const submit = () => {
    if (trimmed !== "") onSubmit(trimmed);
  };
  return (
    <Dialog
      title="Rename image"
      theme={theme}
      onCancel={onCancel}
      actions={
        <>
          <DialogButton label="Cancel" theme={theme} onPress={onCancel} />
          <DialogButton label="Rename" theme={theme} tone="primary" onPress={submit} />
        </>
      }
    >
      <TextInput
        accessibilityLabel="New file name"
        autoFocus
        selectTextOnFocus
        value={name}
        onChangeText={setName}
        onSubmitEditing={submit}
        style={{
          paddingVertical: 8,
          paddingHorizontal: 10,
          borderRadius: 8,
          borderWidth: 1,
          borderColor: theme.colors.border,
          backgroundColor: theme.colors.surface0,
          fontSize: 13,
          color: theme.colors.foreground,
        }}
      />
    </Dialog>
  );
}
