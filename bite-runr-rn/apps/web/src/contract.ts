import type { GuestInvite, GuestOrder, GuestDraft } from "@biterunr/guest";
export type {
  GuestInvite,
  GuestOrder,
  GuestDraft,
  GuestItem,
} from "@biterunr/guest";

export type GuestState = {
  screen: "loading" | "code" | "invite" | "order" | "unavailable";
  invite: GuestInvite | null;
  order: GuestOrder | null;
  busy: boolean;
  error: string | null;
  offline: boolean;
};
export type GuestActions = {
  lookup: (code: string) => Promise<void>;
  join: (name: string) => Promise<void>;
  // Submit all stops together. Max 25 items per stop, 200 chars per item.
  submit: (locations: GuestDraft) => Promise<void>;
  pay: () => Promise<void>;
  retry: () => void;
  // Go to a fresh code entry without deleting the guest's saved access.
  reset: () => void;
};
