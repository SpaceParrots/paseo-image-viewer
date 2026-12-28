import type { MenuEntry } from "./menu";

/** What the file manager is called on the daemon machine. */
export function revealLabel(platform: string | null): string {
  if (platform === "win32") return "Reveal in Explorer";
  if (platform === "darwin") return "Reveal in Finder";
  return "Open containing folder";
}

/**
 * What the image menu can do. An action that is left out does not apply where the menu was
 * opened, and its entry is not shown.
 */
export interface ImageMenuActions {
  openToSide?: () => void;
  copyImage?: () => void;
  copyPath: () => void;
  copyRelativePath?: () => void;
  reveal: () => void;
  download?: () => void;
  addToChat?: () => void;
  rename: () => void;
  duplicate: () => void;
  removeFromGallery?: () => void;
  delete: () => void;
}

type Action = Omit<Extract<MenuEntry, { kind: "action" }>, "kind" | "onSelect"> & { onSelect?: () => void };

/** The image menu, in the order and grouping of the context menu in Paseo's Files browser. */
export function imageMenuEntries(actions: ImageMenuActions, platform: string | null): MenuEntry[] {
  const groups: Action[][] = [
    [{ id: "open-to-side", label: "Open to the side", icon: "ArrowRightToLine", onSelect: actions.openToSide }],
    [
      { id: "copy-image", label: "Copy image", icon: "Images", onSelect: actions.copyImage },
      { id: "copy-path", label: "Copy path", icon: "Copy", onSelect: actions.copyPath },
      { id: "copy-relative-path", label: "Copy relative path", icon: "Copy", onSelect: actions.copyRelativePath },
      { id: "reveal", label: revealLabel(platform), icon: "FolderOpen", onSelect: actions.reveal },
      { id: "download", label: "Download", icon: "Download", onSelect: actions.download },
      { id: "add-to-chat", label: "Add to chat", icon: "MessageSquarePlus", onSelect: actions.addToChat },
    ],
    [
      { id: "rename", label: "Rename", icon: "Pencil", onSelect: actions.rename },
      { id: "duplicate", label: "Duplicate", icon: "CopyPlus", onSelect: actions.duplicate },
    ],
    [
      {
        id: "remove-from-gallery",
        label: "Remove from gallery",
        icon: "ImageMinus",
        onSelect: actions.removeFromGallery,
      },
      { id: "delete", label: "Delete", icon: "Trash2", danger: true, onSelect: actions.delete },
    ],
  ];

  return groups
    .map((group) =>
      group.flatMap(({ onSelect, ...entry }): MenuEntry[] => (onSelect ? [{ kind: "action", ...entry, onSelect }] : [])),
    )
    .filter((group) => group.length > 0)
    .flatMap((group, index): MenuEntry[] =>
      index === 0 ? group : [{ kind: "separator", id: `separator-${index}` }, ...group],
    );
}
