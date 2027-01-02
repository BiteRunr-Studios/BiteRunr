import type { SummaryLine } from "@/hooks/useAiOrderSummary";
import {
  useState,
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
} from "react";
import { useMutation, useAction } from "convex/react";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import * as ImagePicker from "expo-image-picker";
import * as ImageManipulator from "expo-image-manipulator";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { autoMatchReceiptItems } from "@biterunr/shared/fuzzy-match";

const DRAFT_KEY_PREFIX = "receipt-draft:";
const OLD_MANUAL_KEY_PREFIX = "manual-prices-draft:";
const DRAFT_MAX_AGE_MS = 24 * 60 * 60 * 1000; // 24 hours

export type ScanState =
  | "idle"
  | "selecting"
  | "uploading"
  | "parsing"
  | "confirming"
  | "saving"
  | "success"
  | "error";

export interface ParsedReceiptItem {
  name: string;
  quantity: number;
  priceInCents: number | null;
  comboName?: string | null;
  comboItems?: string[];
  comboTotalInCents?: number | null;
}

export interface MatchedItem {
  id: string; // Stable unique identifier for React key
  receiptItem: ParsedReceiptItem;
  matchedOrderItemId: string | null;
  matchedItemName: string | null;
  matchedUserName: string | null;
  confidence: number;
  manualPriceInCents?: number | null;
}

interface ReceiptDraft {
  manual?: boolean;
  prices?: Record<string, number | null>;
  matchedItems: MatchedItem[];
  parsedItems: ParsedReceiptItem[];
  receiptStoreName: string | null;
  receiptTotal: number | null;
  savedAt: number;
}

export interface UseReceiptScanningResult {
  startManualEntry: (total: number | null) => void;
  updateTotal: (total: number | null) => void;
  updatePrice: (id: string, cents: number | null) => void;
  prices: Map<string, number | null>;
  manual: boolean;
  state: ScanState;
  error: string | null;
  parsedItems: ParsedReceiptItem[];
  matchedItems: MatchedItem[];
  receiptStoreName: string | null;
  receiptTotal: number | null;
  photoUri: string | null;
  hasDraft: boolean;
  /** False until this stop’s saved draft has been read. */
  ready: boolean;
  startScan: (source: "camera" | "library") => Promise<void>;
  updateMatch: (
    index: number,
    orderItemId: string | null,
    priceInCents?: number | null,
  ) => void;
  confirmMatches: () => Promise<void>;
  cancelScan: () => void;
  dismissScan: () => void;
  clearDraft: () => Promise<void>;
  resumeDraft: () => void;
  reset: () => void;
}

export function useReceiptScanning(
  orderLocationId: Id<"orderLocations"> | null,
  orderId: Id<"orders"> | null,
  orderItems: SummaryLine[],
): UseReceiptScanningResult {
  const [state, setState] = useState<ScanState>("idle");
  const [error, setError] = useState<string | null>(null);
  const [photoUri, setPhotoUri] = useState<string | null>(null);
  const [draft, setDraft] = useState<(ReceiptDraft & { key: string }) | null>(
    null,
  );
  const [ready, setReady] = useState(false);
  const operation = useRef(0);

  // Convex mutations and actions
  const generateUploadUrl = useMutation(
    api.receiptScanning.generateReceiptUploadUrl,
  );
  const parseReceipt = useAction(api.receiptScanning.parseReceipt);
  const confirmReceiptMatches = useMutation(
    api.receiptScanning.confirmReceiptMatches,
  );

  const draftKey = orderLocationId
    ? `${DRAFT_KEY_PREFIX}${orderLocationId}`
    : null;

  const activeDraft = draft?.key === draftKey ? draft : null;
  // Linked receipt prices and prices entered by hand share one editable list.
  const prices = new Map(
    orderItems.map((line) => [line.id, line.priceInCents]),
  );
  for (const [id, price] of Object.entries(activeDraft?.prices ?? {})) {
    if (prices.has(id)) prices.set(id, price);
  }
  for (const match of activeDraft?.matchedItems ?? []) {
    if (match.matchedOrderItemId && prices.has(match.matchedOrderItemId)) {
      prices.set(
        match.matchedOrderItemId,
        match.manualPriceInCents === undefined
          ? match.receiptItem.priceInCents
          : match.manualPriceInCents,
      );
    }
  }
  const startManualEntry = (total: number | null) => {
    // Starting before the saved draft is read would overwrite its prices.
    if (!draftKey || !ready) return;
    operation.current++;
    if (!activeDraft)
      setDraft({
        key: draftKey,
        manual: true,
        parsedItems: [],
        matchedItems: [],
        receiptStoreName: null,
        receiptTotal: total,
        savedAt: Date.now(),
      });
    setError(null);
    setState("confirming");
  };
  const updateTotal = (receiptTotal: number | null) => {
    setDraft((prev) => prev && { ...prev, receiptTotal, savedAt: Date.now() });
  };
  const updatePrice = (id: string, cents: number | null) => {
    setDraft((prev) => {
      if (!prev) return prev;
      const linkedIndex = prev.matchedItems.findIndex(
        (m) => m.matchedOrderItemId === id,
      );
      if (linkedIndex === -1)
        return {
          ...prev,
          prices: { ...prev.prices, [id]: cents },
          savedAt: Date.now(),
        };
      const matchedItems = [...prev.matchedItems];
      matchedItems[linkedIndex] = {
        ...matchedItems[linkedIndex],
        manualPriceInCents: cents,
      };
      return { ...prev, matchedItems, savedAt: Date.now() };
    });
  };

  // Closing review or cancelling the picker leaves the last draft intact.
  const reset = useCallback(() => {
    setState("idle");
    setError(null);
    setPhotoUri(null);
  }, []);

  // Invalidate pending work even when the user leaves a stop and returns to it.
  useLayoutEffect(() => {
    let active = true;
    operation.current++;
    reset();
    setDraft(null);
    setReady(false);
    if (draftKey) {
      // Carry over in-progress prices from the former manual-only sheet.
      const oldKey = OLD_MANUAL_KEY_PREFIX + orderLocationId;
      AsyncStorage.getItem(draftKey)
        .then(async (raw) => {
          if (raw || !active) return raw;
          const manual = await AsyncStorage.getItem(oldKey);
          if (!manual || !active) return null;
          const next = JSON.stringify({
            ...JSON.parse(manual),
            manual: true,
            parsedItems: [],
            matchedItems: [],
            receiptStoreName: null,
            receiptTotal: null,
          });
          await AsyncStorage.setItem(draftKey, next);
          await AsyncStorage.removeItem(oldKey);
          return next;
        })
        .then((raw) => {
          if (!raw || !active) return;
          const saved: ReceiptDraft = JSON.parse(raw);
          if (Date.now() - saved.savedAt > DRAFT_MAX_AGE_MS) {
            return AsyncStorage.removeItem(draftKey);
          }
          setDraft({ ...saved, key: draftKey });
        })
        .catch((e) => console.error("Failed to read receipt draft:", e))
        .finally(() => {
          if (active) setReady(true);
        });
    }
    return () => {
      active = false;
      operation.current++;
    };
  }, [draftKey, reset, orderLocationId]);

  useEffect(() => {
    if (!activeDraft || state !== "confirming") return;
    AsyncStorage.setItem(activeDraft.key, JSON.stringify(activeDraft)).catch(
      (e) => console.error("Failed to save receipt draft:", e),
    );
  }, [activeDraft, state]);

  const clearDraft = useCallback(async () => {
    if (!draftKey || !ready) return;
    const version = ++operation.current;
    try {
      await AsyncStorage.removeItem(draftKey);
      if (operation.current !== version) return;
      setDraft(null);
      reset();
    } catch (e) {
      console.error("Failed to clear receipt draft:", e);
      if (operation.current !== version) return;
      setError("Couldn’t discard the draft. Please try again.");
      setState("error");
    }
  }, [draftKey, ready, reset]);

  const resumeDraft = useCallback(() => {
    if (activeDraft) setState("confirming");
  }, [activeDraft]);

  const dismissScan = useCallback(() => {
    if (state !== "saving") setState("idle");
  }, [state]);

  const startScan = useCallback(
    async (source: "camera" | "library") => {
      // Prevent starting a new scan while one is already in progress
      if (state !== "idle" && state !== "error" && state !== "success") {
        return;
      }

      if (!orderLocationId || !draftKey) {
        setError("No location selected");
        return;
      }
      if (!ready) return;
      const version = ++operation.current;
      const isStale = () => version !== operation.current;

      try {
        setError(null);

        setState("selecting");
        if (source === "camera") {
          const { status } = await ImagePicker.requestCameraPermissionsAsync();
          if (isStale()) return;
          if (status !== "granted") {
            setError("Camera permission is required to take photos");
            setState("error");
            return;
          }
        } else {
          const { status } =
            await ImagePicker.requestMediaLibraryPermissionsAsync();
          if (isStale()) return;
          if (status !== "granted") {
            setError("Photo library permission is required");
            setState("error");
            return;
          }
        }

        if (isStale()) return;
        // Pick or take image (don't set state until after picker returns)
        const result =
          source === "camera"
            ? await ImagePicker.launchCameraAsync({
                mediaTypes: ["images"],
                quality: 0.8,
                base64: false,
              })
            : await ImagePicker.launchImageLibraryAsync({
                mediaTypes: ["images"],
                quality: 0.8,
                base64: false,
              });

        if (isStale()) return;
        if (result.canceled || !result.assets?.[0]) {
          setState("idle");
          return;
        }

        const asset = result.assets[0];

        // Upload to Convex storage
        setState("uploading");

        // Compress and convert to JPEG (handles HEIC, PNG, etc.)
        const manipulated = await ImageManipulator.manipulateAsync(
          asset.uri,
          [{ resize: { width: 1500 } }],
          { compress: 0.8, format: ImageManipulator.SaveFormat.JPEG },
        );
        if (isStale()) return;
        setPhotoUri(manipulated.uri);

        const uploadUrl = await generateUploadUrl();

        // Fetch the compressed image and upload
        const response = await fetch(manipulated.uri);
        const blob = await response.blob();

        if (isStale()) return;
        const uploadResponse = await fetch(uploadUrl, {
          method: "POST",
          body: blob,
          headers: {
            "Content-Type": "image/jpeg",
          },
        });

        if (!uploadResponse.ok) {
          throw new Error("Failed to upload image");
        }

        const { storageId } = await uploadResponse.json();
        if (!storageId) {
          throw new Error("Upload succeeded but no storage ID returned");
        }

        if (isStale()) return;
        // Parse the receipt
        setState("parsing");

        const parseResult = await parseReceipt({
          storageId: storageId as Id<"_storage">,
          orderLocationId,
        });

        if (isStale()) return;
        if (!parseResult.success || !parseResult.items) {
          setError(parseResult.error || "Failed to parse receipt");
          setState("error");
          return;
        }

        setDraft({
          key: draftKey,
          parsedItems: parseResult.items,
          receiptStoreName: parseResult.storeName || null,
          receiptTotal: parseResult.totalInCents ?? null,
          matchedItems: autoMatchReceiptItems(parseResult.items, orderItems),
          savedAt: Date.now(),
        });
        setState("confirming");
      } catch (err) {
        if (isStale()) return;
        console.error("Receipt scanning error:", err);
        const message = err instanceof Error ? err.message : "";

        // Translate common technical errors into short toast-friendly messages
        if (
          message.includes("Failed to upload image") ||
          message.includes("no storage ID")
        ) {
          setError("Couldn't upload photo");
        } else if (
          message.includes("network") ||
          message.includes("fetch") ||
          message.includes("Network request failed")
        ) {
          setError("No internet connection");
        } else if (message.includes("Not authenticated")) {
          setError("Session expired, please sign in");
        } else if (message.includes("Not authorized")) {
          setError("Not authorized");
        } else {
          setError("Couldn't scan receipt");
        }
        setState("error");
      }
    },
    [
      state,
      orderLocationId,
      orderItems,
      generateUploadUrl,
      parseReceipt,
      draftKey,
      ready,
    ],
  );

  const updateMatch = useCallback(
    (
      index: number,
      orderItemId: string | null,
      priceInCents?: number | null,
    ) => {
      setDraft((prev) => {
        if (!prev || prev.key !== draftKey) return prev;
        const updated = [...prev.matchedItems];
        if (updated[index]) {
          // Find the order item name if we have an ID
          const matchedOrderItem = orderItems?.find(
            (oi) => oi.id === orderItemId,
          );

          updated[index] = {
            ...updated[index],
            matchedOrderItemId: orderItemId,
            matchedItemName: matchedOrderItem?.text ?? null,
            matchedUserName: matchedOrderItem?.userName ?? null,
            confidence: orderItemId ? 1 : 0, // Manual selection = 100% confidence
            manualPriceInCents:
              priceInCents !== undefined
                ? priceInCents
                : updated[index].manualPriceInCents,
          };
        }
        return { ...prev, matchedItems: updated, savedAt: Date.now() };
      });
    },
    [orderItems, draftKey],
  );

  const confirmMatches = useCallback(async () => {
    if (!orderId || !orderLocationId || !activeDraft) {
      setError("No order or location selected");
      return;
    }

    const version = ++operation.current;
    try {
      setState("saving");

      const matches = [...prices].flatMap(([id, priceInCents]) =>
        priceInCents === null
          ? []
          : [{ orderItemId: id as Id<"orderItems">, priceInCents }],
      );
      if (matches.length !== orderItems.length || !matches.length) {
        setError("Enter a price for every item, including $0 for free items.");
        setState("error");
        return;
      }
      await confirmReceiptMatches({
        matches,
        orderId,
        orderLocationId,
        receiptTotalInCents: activeDraft.receiptTotal,
      });

      AsyncStorage.removeItem(activeDraft.key).catch((e) =>
        console.error("Failed to clear draft after save:", e),
      );
      if (version !== operation.current) return;
      setState("success");
      setDraft(null);
      setError(null);
    } catch (err) {
      if (version !== operation.current) return;
      console.error("Error saving matches:", err);
      const message = err instanceof Error ? err.message : "";

      if (
        message.includes("network") ||
        message.includes("fetch") ||
        message.includes("Network request failed")
      ) {
        setError("No internet connection");
      } else if (message.includes("Not authenticated")) {
        setError("Session expired, please sign in");
      } else if (message.includes("after payment has started")) {
        setError(
          "A payment has already started. You can’t change that person’s share.",
        );
      } else if (
        message.includes("pickup list changed") ||
        message.includes("Price every item")
      ) {
        setError("The order changed. Check the items and try again.");
      } else {
        setError("Couldn’t save prices. Your draft is still here.");
      }
      setState("error");
    }
  }, [
    orderId,
    orderLocationId,
    activeDraft,
    confirmReceiptMatches,
    prices,
    orderItems.length,
  ]);

  return {
    startManualEntry,
    updateTotal,
    updatePrice,
    prices,
    manual: activeDraft?.manual ?? false,
    state,
    error,
    parsedItems: activeDraft?.parsedItems ?? [],
    matchedItems: activeDraft?.matchedItems ?? [],
    receiptStoreName: activeDraft?.receiptStoreName ?? null,
    receiptTotal: activeDraft?.receiptTotal ?? null,
    photoUri,
    hasDraft: activeDraft !== null,
    ready,
    startScan,
    updateMatch,
    confirmMatches,
    cancelScan: reset,
    dismissScan,
    clearDraft,
    resumeDraft,
    reset,
  };
}
