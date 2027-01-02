export type GuestInvite = {
  code: string;
  orderName: string;
  runner: string;
  locations: string[];
};

export type GuestItem = { text: string; price: number | null };
export type GuestOrder = {
  orderName: string;
  runner: string;
  name: string;
  phase:
    | "ordering"
    | "waiting"
    | "paused"
    | "due"
    | "pending"
    | "paid"
    | "cancelled";
  editable: boolean;
  locations: { id: string; name: string; items: GuestItem[] }[];
  // All amounts in CAD cents. A zero amount is valid.
  amount: number;
  fee: number;
  canPay: boolean;
  paidInPerson: boolean;
};

export type GuestDraft = { id: string; items: string[] }[];
