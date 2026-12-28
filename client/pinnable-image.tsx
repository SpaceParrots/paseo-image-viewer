import { useComposers } from "@getpaseo/plugin/client";
import { copyText, useToast } from "@getpaseo/plugin/client/ui";
import { type ReactNode, useMemo, useState } from "react";
import { View } from "react-native";
import { PinMarkers, PinNotes } from "./pin-notes";
import { type Pin, pinsAsText, recallPins, rememberPins, withPin } from "./pins";
import { StageButton } from "./stage-toolbar";
import { useNaturalSize } from "./use-natural-size";
import { ZoomableImage, type ZoomableImageProps } from "./zoomable-image";

export interface PinnableImageProps
  extends Pick<ZoomableImageProps, "image" | "uri" | "theme" | "onError" | "onSwipe"> {
  /** The agent whose message box gets the notes; null means the chat that has focus. */
  agentId: string | null;
  tools?: ReactNode;
  /** Called once the notes are in the message box. */
  onSent?: () => void;
}

/** The large view of an image, with pins: press a spot, write a note, put them all in the chat. */
export function PinnableImage({ agentId, tools, onSent, ...view }: PinnableImageProps) {
  const { image, uri, theme } = view;
  const toast = useToast();
  const natural = useNaturalSize(image, uri);
  const [pins, setPins] = useState<readonly Pin[]>(() => recallPins(image));
  const [pinning, setPinning] = useState(pins.length > 0);
  const selector = useMemo(() => (agentId ? { agentId } : ({ focused: true } as const)), [agentId]);
  const [composer] = useComposers(selector);

  const change = (next: readonly Pin[]) => {
    rememberPins(image, next);
    setPins(next);
  };

  const send = async () => {
    const text = pinsAsText(image.path, natural.real ? natural.size : null, pins);
    try {
      if (composer) composer.insertText(text);
      else await copyText(text);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : String(error));
      return;
    }
    change([]);
    setPinning(false);
    if (!composer) {
      toast.show("Notes copied. Paste them into a chat.");
      return;
    }
    onSent?.();
    // The notes are in the message box by now; not reaching it with the cursor is no failure.
    composer.focus().catch(() => toast.show("Notes added to the message box"));
  };

  const { width, height } = natural.size;
  return (
    <View style={{ flex: 1 }}>
      <ZoomableImage
        {...view}
        onTapImage={
          pinning ? (point) => change(withPin(pins, { x: point.x / width, y: point.y / height })) : undefined
        }
        renderOverlay={
          pinning ? (locate) => <PinMarkers pins={pins} theme={theme} locate={locate} /> : undefined
        }
        tools={
          <>
            {tools}
            <StageButton
              icon="MapPin"
              label={pinning ? "Hide pins" : "Pin notes to the image"}
              theme={theme}
              active={pinning}
              onPress={() => setPinning((on) => !on)}
            />
          </>
        }
      />
      {pinning ? (
        <PinNotes
          pins={pins}
          theme={theme}
          sendLabel={composer ? "Add to chat" : "Copy notes"}
          onChange={change}
          onSend={() => void send()}
        />
      ) : null}
    </View>
  );
}
