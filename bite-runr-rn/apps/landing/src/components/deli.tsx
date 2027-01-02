import type { ReactNode } from "react";
import { motion } from "framer-motion";
import type { LucideIcon } from "lucide-react";

export function Wordmark({ className = "" }: { className?: string }) {
  return <span className={`wordmark ${className}`}>BiteRunr</span>;
}

const people = {
  Maya: "bg-lilac-soft text-lilac-ink",
  Jon: "bg-mint-soft text-mint-ink",
  Sam: "bg-coral-soft text-coral-ink",
  You: "bg-yolk text-ink",
};

export type Person = keyof typeof people;

export function Avatar({
  name,
  className = "",
}: {
  name: Person;
  className?: string;
}) {
  return (
    <span
      className={`inline-flex size-8 shrink-0 items-center justify-center rounded-full text-[13px] font-bold ${people[name]} ${className}`}
    >
      {name[0]}
    </span>
  );
}

/** Receipt with zigzag ends and a checked header, like DeliReceipt in the app. */
export function Receipt({
  children,
  className = "",
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={`torn-top torn-bottom relative bg-card pt-1.5 [--sheet:var(--color-card)] ${className}`}
    >
      <div className="checks" />
      <div className="px-5 py-4 sm:px-6">{children}</div>
    </div>
  );
}

export function IconDisc({ icon: Icon }: { icon: LucideIcon }) {
  return (
    <span className="flex size-12 shrink-0 items-center justify-center rounded-full border-2 border-ink bg-orange text-ink">
      <Icon className="size-[22px]" />
    </span>
  );
}

export function Reveal({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <motion.div
      className={className}
      initial={{ opacity: 0, y: 24 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: "-60px" }}
      transition={{ duration: 0.5, ease: "easeOut" }}
    >
      {children}
    </motion.div>
  );
}
