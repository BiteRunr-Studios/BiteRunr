import { DeliSheet } from "@/components/br/page";
import { useEffect, useRef, useState } from "react";
import { Modal, ScrollView, View } from "react-native";
import {
  ExpoSpeechRecognitionModule,
  useSpeechRecognitionEvent,
} from "expo-speech-recognition";
import { useAction } from "convex/react";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";

import { BrButton, BrIconButton, BrText, DeliCheck } from "@/components/br";
import { BR } from "@/lib/br-theme";

function normalizeVoiceTranscript(text: string) {
  return text.replace(/\s+/g, " ").trim();
}

function mergeVoiceTranscriptSegments(committed: string, incoming: string) {
  const normalizedCommitted = normalizeVoiceTranscript(committed);
  const normalizedIncoming = normalizeVoiceTranscript(incoming);
  if (!normalizedIncoming) return normalizedCommitted;
  if (!normalizedCommitted) return normalizedIncoming;
  if (normalizedIncoming === normalizedCommitted) return normalizedCommitted;
  if (normalizedIncoming.startsWith(normalizedCommitted))
    return normalizedIncoming;
  if (normalizedCommitted.startsWith(normalizedIncoming))
    return normalizedCommitted;
  return normalizeVoiceTranscript(
    `${normalizedCommitted} ${normalizedIncoming}`,
  );
}

function getSpeechErrorMessage(error: unknown) {
  const message =
    error instanceof Error
      ? error.message
      : typeof error === "string"
        ? error
        : typeof error === "object" && error !== null && "error" in error
          ? String((error as { error?: unknown }).error ?? "")
          : "";
  if (
    message.includes("not-allowed") ||
    message.includes("permission") ||
    message.includes("denied")
  ) {
    return "Microphone access is required to use voice ordering.";
  }
  if (
    message.includes("no-speech") ||
    message.includes("speech-timeout") ||
    message.includes("audio-capture")
  ) {
    return "We didn't catch that. Try speaking a little closer to your phone.";
  }
  return "Voice ordering isn't available right now. Please try again.";
}

export function VoiceOrder({
  orderUserId,
  locationId,
  items,
  onApply,
  onClose,
}: {
  orderUserId: Id<"orderUsers">;
  locationId: Id<"orderLocations">;
  items: string[];
  onApply: (items: string[]) => void;
  onClose: () => void;
}) {
  const parseVoiceOrderItems = useAction(api.orderItems.parseVoiceOrderItems);
  const [transcript, setTranscript] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [listening, setListening] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [parsed, setParsed] = useState<string[]>([]);
  const active = useRef(false);
  const committed = useRef("");
  const latest = useRef("");

  useEffect(
    () => () => {
      if (active.current) {
        active.current = false;
        ExpoSpeechRecognitionModule.abort();
      }
    },
    [],
  );

  async function parse() {
    if (!latest.current) {
      setError("We didn’t catch that. Try again or type your items.");
      return;
    }
    setProcessing(true);
    try {
      const result = await parseVoiceOrderItems({
        orderUserId,
        orderLocationId: locationId,
        existingItems: items,
        transcript: latest.current,
      });
      if (result.items.length > 0) setParsed(result.items);
      else
        setError(
          "We couldn’t pick out the items. Try again or type your order.",
        );
    } catch {
      setError("We couldn’t process your order. Try again or type your items.");
    } finally {
      setProcessing(false);
    }
  }

  function fail(reason: unknown) {
    active.current = false;
    setListening(false);
    setError(getSpeechErrorMessage(reason));
  }

  useSpeechRecognitionEvent("start", () => setListening(true));
  useSpeechRecognitionEvent("result", (event) => {
    const text = event.results[0]?.transcript;
    if (!active.current || !text) return;
    latest.current = mergeVoiceTranscriptSegments(committed.current, text);
    if (event.isFinal) committed.current = latest.current;
    setTranscript(latest.current);
  });
  useSpeechRecognitionEvent("error", fail);
  useSpeechRecognitionEvent("end", () => {
    if (!active.current) return;
    active.current = false;
    setListening(false);
    void parse();
  });

  async function start() {
    if (active.current) return;
    active.current = true;
    committed.current = "";
    latest.current = "";
    setTranscript("");
    setError(null);
    try {
      const permission =
        await ExpoSpeechRecognitionModule.requestPermissionsAsync();
      if (!active.current) return;
      if (!permission.granted) throw new Error("permission-denied");
      ExpoSpeechRecognitionModule.start({
        lang: "en-US",
        interimResults: true,
        addsPunctuation: true,
        continuous: true,
        contextualStrings: items.slice(0, 10),
        androidIntentOptions: {
          EXTRA_SPEECH_INPUT_COMPLETE_SILENCE_LENGTH_MILLIS: 60_000,
          EXTRA_SPEECH_INPUT_POSSIBLY_COMPLETE_SILENCE_LENGTH_MILLIS: 15_000,
        },
      });
    } catch (reason) {
      fail(reason);
    }
  }

  function stop() {
    try {
      ExpoSpeechRecognitionModule.stop();
    } catch (reason) {
      fail(reason);
    }
  }

  return (
    <Modal
      visible
      onShow={start}
      presentationStyle="pageSheet"
      animationType="slide"
      onRequestClose={onClose}
    >
      <DeliSheet>
        <View
          className="flex-1 px-6 pt-6"
          style={{ backgroundColor: BR.paper }}
        >
          <View className="mb-4 flex-row items-center justify-between gap-2">
            <BrText variant="h2" className="flex-1">
              {parsed.length
                ? "Your order"
                : listening
                  ? "Listening…"
                  : processing
                    ? "Writing your list…"
                    : "Dictate"}
            </BrText>
            <BrIconButton
              name="X"
              accessibilityLabel="Close voice ordering"
              onPress={onClose}
            />
          </View>
          <DeliCheck size={6} />
          <ScrollView className="flex-1" contentContainerClassName="gap-4 py-6">
            {parsed.length > 0 ? (
              <BrText variant="h3" style={{ lineHeight: 32 }}>
                {parsed.join("\n")}
              </BrText>
            ) : (
              <BrText variant="h3" color={transcript ? BR.ink : BR.ink3}>
                {transcript || "Say your items and any changes to the list."}
              </BrText>
            )}
            {error && (
              <BrText accessibilityRole="alert" color={BR.coralInk}>
                {error}
              </BrText>
            )}
          </ScrollView>
          <View className="gap-3 pb-4">
            {parsed.length ? (
              <BrButton
                size="lg"
                label="Use this list"
                onPress={() => {
                  onApply(parsed);
                  void onClose();
                }}
              />
            ) : listening ? (
              <BrButton size="lg" label="Stop listening" onPress={stop} />
            ) : (
              <BrButton
                size="lg"
                loading={processing || !error}
                label="Try again"
                onPress={start}
              />
            )}
          </View>
        </View>
      </DeliSheet>
    </Modal>
  );
}
