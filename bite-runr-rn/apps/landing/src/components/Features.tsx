import type { ReactNode } from "react";
import { Bell, Check, Plus } from "lucide-react";
import { Avatar, Receipt, Reveal, type Person } from "./deli";

// A made-up code: corner squares plus a fixed scatter of modules.
const SIZE = 21;
const modules = Array.from({ length: SIZE * SIZE }, (_, i) => {
  const x = i % SIZE;
  const y = Math.floor(i / SIZE);
  const corner = (x < 8 && y < 8) || (x > 12 && y < 8) || (x < 8 && y > 12);
  const center = x > 6 && x < 14 && y > 6 && y < 14;
  return !corner && !center && (x * 7 + y * 13 + x * y * 3) % 5 < 2
    ? `M${x} ${y}h1v1h-1z`
    : "";
}).join("");

function QrInvite() {
  return (
    <div className="relative mx-auto w-52 -rotate-3 rounded-[21px] border-2 border-b-[6px] border-ink bg-card p-5">
      <svg viewBox={`0 0 ${SIZE} ${SIZE}`} className="w-full text-ink">
        <path d={modules} fill="currentColor" />
        {[
          [0, 0],
          [14, 0],
          [0, 14],
        ].map(([x, y]) => (
          <g key={`${x}-${y}`} transform={`translate(${x} ${y})`}>
            <rect
              x=".5"
              y=".5"
              width="6"
              height="6"
              rx="1.2"
              fill="none"
              stroke="currentColor"
            />
            <rect x="2" y="2" width="3" height="3" rx=".6" fill="currentColor" />
          </g>
        ))}
      </svg>
      <img
        src="/logo.svg"
        alt=""
        className="absolute left-1/2 top-1/2 w-20 -translate-x-1/2 -translate-y-1/2"
      />
    </div>
  );
}

function ScannedReceipt() {
  const lines: [string, string, Person][] = [
    ["PAD THAI", "13.00", "Maya"],
    ["GRN CURRY", "15.00", "Jon"],
    ["BASIL FR RICE", "12.00", "Sam"],
  ];
  return (
    <div className="mx-auto w-full max-w-sm rotate-2 py-2 drop-shadow-[0_3px_3px_rgb(83_28_16/0.14)]">
      <Receipt>
        <ul className="font-mono text-[15px] font-semibold">
          {lines.map(([item, price, name]) => (
            <li key={item} className="flex items-center gap-3 py-1.5">
              <span className="flex-1">{item}</span>
              <span>{price}</span>
              <Avatar name={name} className="font-sans" />
            </li>
          ))}
        </ul>
      </Receipt>
    </div>
  );
}

function LiveOrder() {
  const added: [Person, string][] = [
    ["Sam", "Basil fried rice"],
    ["Jon", "Green curry"],
    ["Maya", "Pad thai"],
  ];
  return (
    <ul className="mx-auto grid w-full max-w-xs gap-2.5">
      {added.map(([name, item], i) => (
        <li
          key={name}
          className="flex items-center gap-3 rounded-2xl border-[1.5px] border-ink/30 bg-card p-3 font-semibold"
          style={{ marginLeft: i * 14, marginRight: (2 - i) * 14 }}
        >
          <Avatar name={name} />
          <span className="flex-1">{item}</span>
          <Plus className="size-5 text-orange-deep" strokeWidth={3} />
        </li>
      ))}
    </ul>
  );
}

function Settlement() {
  const shares: [Person, string, boolean][] = [
    ["Maya", "$15.00", true],
    ["Jon", "$17.00", true],
    ["Sam", "$14.00", false],
  ];
  return (
    <ul className="mx-auto w-full max-w-md rounded-[21px] border-2 border-b-[6px] border-ink bg-card px-5 py-1.5">
      {shares.map(([name, amount, paid]) => (
        <li
          key={name}
          className="flex items-center gap-3 border-dashed border-ink/35 py-3 font-semibold not-first:border-t-2"
        >
          <Avatar name={name} />
          <span className="flex-1">{name}</span>
          <span className="font-mono text-[15px]">{amount}</span>
          <span
            className={`flex w-[5.6rem] items-center justify-center gap-1.5 rounded-full py-1.5 text-sm ${
              paid ? "bg-mint-soft text-mint-ink" : "bg-orange text-ink"
            }`}
          >
            {paid ? (
              <Check className="size-4" strokeWidth={3} />
            ) : (
              <Bell className="size-4" strokeWidth={2.5} />
            )}
            {paid ? "Paid" : "Nudge"}
          </span>
        </li>
      ))}
    </ul>
  );
}

const features: {
  title: string;
  description: string;
  art: ReactNode;
  className: string;
}[] = [
  {
    title: "QR code invites",
    description:
      "Share orders instantly. Friends scan a code and jump right into the order.",
    art: <QrInvite />,
    className: "bg-yolk lg:col-span-5",
  },
  {
    title: "AI receipt scanning",
    description:
      "Snap a photo of the receipt and items are auto-extracted. No more manual entry or guessing who ordered what.",
    art: <ScannedReceipt />,
    className: "bg-orange-soft lg:col-span-7",
  },
  {
    title: "Settlement tracking",
    description:
      "Know exactly who's paid and who hasn't. Send gentle nudges with one tap.",
    art: <Settlement />,
    className: "bg-orange-soft lg:col-span-7",
  },
  {
    title: "Real-time sync",
    description:
      "Everyone sees updates live as items are added. No refresh needed. The order builds itself.",
    art: <LiveOrder />,
    className: "bg-paper-2 lg:col-span-5",
  },
];

export default function Features() {
  return (
    <section className="mx-auto max-w-[79rem] px-6 pb-28 md:pb-40">
      <div className="checks" />
      <h2 className="display mt-20 max-w-[14ch] text-[clamp(2.6rem,1.8rem+3vw,4.5rem)] md:mt-28">
        Built for the way you actually order
      </h2>
      <p className="mt-5 max-w-[56ch] text-lg text-ink-2 md:text-xl">
        Every feature designed to make group food ordering effortless.
      </p>

      <div className="mt-12 grid gap-5 md:mt-16 lg:grid-cols-12">
        {features.map(({ title, description, art, className }) => (
          <Reveal
            key={title}
            className={`flex flex-col overflow-hidden rounded-[21px] ${className}`}
          >
            <div
              className="flex min-h-72 flex-1 items-center px-6 pt-9"
              aria-hidden="true"
            >
              {art}
            </div>
            <div className="p-7 md:p-9">
              <h3 className="display text-[2rem]">{title}</h3>
              <p className="mt-3 max-w-[46ch] text-lg leading-relaxed text-ink-2">
                {description}
              </p>
            </div>
          </Reveal>
        ))}
      </div>
    </section>
  );
}
