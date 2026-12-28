import { useComposers, useRpc } from "@getpaseo/plugin/client";
import { copyText, useToast } from "@getpaseo/plugin/client/ui";
import { useEffect, useMemo, useState } from "react";
import type { ImageRef } from "../shared/images";
import {
  deleteFileRpc,
  duplicateFileRpc,
  hostInfoRpc,
  renameFileRpc,
  revealFileRpc,
  showInPanelRpc,
} from "../shared/rpc";
import type { Theme } from "./controls";
import { ConfirmDialog, RenameDialog } from "./dialogs";
import type { Point } from "./geometry";
import { Menu } from "./menu";
import { imageMenuEntries } from "./menu-entries";
import { relativePath } from "./paths";
import { useImageLoader } from "./use-image";
import { canCopyImages, canSaveFiles, copyImage, saveAs } from "./web";

/** Where a menu was opened: this decides which host is asked and what "relative" and "chat" mean. */
export interface ImageMenuScope {
  hostId: string;
  /** Null when the image belongs to no workspace; "Open to the side" is then left out. */
  workspaceId: string | null;
  /** The agent whose chat "Add to chat" writes into; null means the chat that has focus. */
  agentId: string | null;
  /** The folder "Copy relative path" starts from. */
  baseDir: string | null;
}

export type FileChange = { type: "renamed"; image: ImageRef } | { type: "deleted" };

export interface ImageMenuProps {
  image: ImageRef;
  /** Where the menu opens, in window coordinates; null while it is closed. */
  anchor: Point | null;
  theme: Theme;
  scope: ImageMenuScope;
  onClose: () => void;
  /** False where the image is in the side panel already. */
  canOpenToSide?: boolean;
  /** Called once the image is on its way to the side panel. */
  onOpenedToSide?: () => void;
  /** Present where the image sits in a gallery it can be removed from. */
  onRemoveFromGallery?: () => void;
  /** Called after the file was renamed or deleted on disk. */
  onFileChange?: (change: FileChange) => void;
  /** Called when the rename or delete dialog opens or closes. */
  onDialogChange?: (open: boolean) => void;
  /** A URL of the image's bytes, if the caller has one; otherwise the image is loaded on demand. */
  downloadUrl?: string;
}

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

/** One request per host, however many menus ask. */
const platformRequests = new Map<string, Promise<string>>();

/** The operating system of the daemon machine; null until it is known. */
function useHostPlatform(hostId: string): string | null {
  const hostInfo = useRpc(hostInfoRpc);
  const [platform, setPlatform] = useState<string | null>(null);
  useEffect(() => {
    let active = true;
    const request = platformRequests.get(hostId) ?? hostInfo({}).then((info) => info.platform);
    platformRequests.set(hostId, request);
    request.then(
      (value) => {
        if (active) setPlatform(value);
      },
      () => platformRequests.delete(hostId),
    );
    return () => {
      active = false;
    };
  }, [hostId, hostInfo]);
  return platform;
}

type PendingDialog = { kind: "rename" | "delete"; image: ImageRef };

/** The open menu. Mounted only while the menu shows, so closed menus cost nothing. */
function OpenImageMenu({
  image,
  anchor,
  theme,
  scope,
  onClose,
  canOpenToSide = true,
  onOpenedToSide,
  onRemoveFromGallery,
  downloadUrl,
  onDialog,
}: ImageMenuProps & { anchor: Point; onDialog: (dialog: PendingDialog) => void }) {
  const toast = useToast();
  const platform = useHostPlatform(scope.hostId);
  const loadImage = useImageLoader();
  const showInPanel = useRpc(showInPanelRpc);
  const reveal = useRpc(revealFileRpc);
  const duplicate = useRpc(duplicateFileRpc);
  const composerSelector = useMemo(
    () => (scope.agentId ? { agentId: scope.agentId } : ({ focused: true } as const)),
    [scope.agentId],
  );
  const [composer] = useComposers(composerSelector);

  /** Runs an action and reports how it went. */
  const run = (action: Promise<unknown>, done?: string) =>
    action.then(
      () => (done ? toast.show(done) : undefined),
      (error: unknown) => toast.error(messageOf(error)),
    );

  const { workspaceId } = scope;
  const relative = scope.baseDir ? relativePath(image.path, scope.baseDir) : null;
  const entries = imageMenuEntries(
    {
      openToSide:
        canOpenToSide && workspaceId
          ? () =>
              run(
                showInPanel({ workspaceId, agentId: scope.agentId, path: image.path, cwd: null }).then(onOpenedToSide),
              )
          : undefined,
      copyImage: canCopyImages() ? () => run(copyImage(loadImage(image)), "Image copied") : undefined,
      copyPath: () => run(copyText(image.path), "Path copied"),
      copyRelativePath: relative ? () => run(copyText(relative), "Relative path copied") : undefined,
      reveal: () => run(reveal({ path: image.path })),
      download: canSaveFiles
        ? () => run(Promise.resolve(downloadUrl ?? loadImage(image)).then((url) => saveAs(url, image.name)))
        : undefined,
      addToChat: composer
        ? () => {
            composer.insertText(`${image.path} `);
            return run(composer.focus());
          }
        : undefined,
      rename: () => onDialog({ kind: "rename", image }),
      duplicate: () =>
        run(
          duplicate({ path: image.path }).then((copy) => toast.show(`Created ${copy.image.name}`)),
        ),
      removeFromGallery: onRemoveFromGallery,
      delete: () => onDialog({ kind: "delete", image }),
    },
    platform,
  );

  return <Menu anchor={anchor} entries={entries} theme={theme} onClose={onClose} />;
}

/**
 * The menu of one image: the file actions of Paseo's Files browser, plus the viewer's own. Used
 * for right-clicks in the chat and for the three-dot buttons. Stays mounted while closed, because
 * the rename and delete dialogs outlive the menu that opened them.
 */
export function ImageMenu(props: ImageMenuProps) {
  const { theme, onFileChange, onDialogChange } = props;
  const toast = useToast();
  const rename = useRpc(renameFileRpc);
  const remove = useRpc(deleteFileRpc);
  const [dialog, setDialog] = useState<PendingDialog | null>(null);
  const closeDialog = () => setDialog(null);
  const dialogOpen = dialog !== null;
  useEffect(() => onDialogChange?.(dialogOpen), [dialogOpen, onDialogChange]);

  const submitRename = (target: ImageRef, name: string) => {
    closeDialog();
    rename({ path: target.path, name }).then(
      ({ image }) => onFileChange?.({ type: "renamed", image }),
      (error: unknown) => toast.error(messageOf(error)),
    );
  };

  const confirmDelete = (target: ImageRef) => {
    closeDialog();
    remove({ path: target.path }).then(
      () => {
        toast.show(`Deleted ${target.name}`);
        onFileChange?.({ type: "deleted" });
      },
      (error: unknown) => toast.error(messageOf(error)),
    );
  };

  return (
    <>
      {props.anchor ? <OpenImageMenu {...props} anchor={props.anchor} onDialog={setDialog} /> : null}
      {dialog?.kind === "rename" ? (
        <RenameDialog
          currentName={dialog.image.name}
          theme={theme}
          onSubmit={(name) => submitRename(dialog.image, name)}
          onCancel={closeDialog}
        />
      ) : null}
      {dialog?.kind === "delete" ? (
        <ConfirmDialog
          title={`Delete ${dialog.image.name}?`}
          message={`${dialog.image.path}\n\nThe file is deleted from disk. This cannot be undone.`}
          confirmLabel="Delete"
          theme={theme}
          onConfirm={() => confirmDelete(dialog.image)}
          onCancel={closeDialog}
        />
      ) : null}
    </>
  );
}
