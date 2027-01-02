import { CreditCard, Lock, ShieldCheck } from "lucide-react";
import { IconDisc } from "./deli";

const points = [
  {
    icon: Lock,
    title: "End-to-end encryption",
    description:
      "Card details never touch our servers. Stripe handles everything securely.",
  },
  {
    icon: ShieldCheck,
    title: "PCI Level 1 certified",
    description:
      "Stripe meets the highest level of payment security standards in the industry.",
  },
  {
    icon: CreditCard,
    title: "Fraud protection built in",
    description:
      "Machine-learning fraud detection on every transaction, powered by Stripe Radar.",
  },
];

export default function Payments() {
  return (
    <section className="torn-top relative bg-ink text-paper [--sheet:var(--color-ink)] [--tooth:16px]">
      <div className="mx-auto grid max-w-[79rem] gap-14 px-6 py-24 md:py-32 lg:grid-cols-2 lg:gap-20">
        <div>
          <h2 className="display text-[clamp(2.6rem,1.8rem+3vw,4.5rem)]">
            Payments powered by Stripe
          </h2>
          <p className="mt-6 max-w-[46ch] text-lg leading-relaxed text-orange-soft md:text-xl">
            Your money is in safe hands. Every payment is processed through
            Stripe, the same platform trusted by Amazon, Google, and millions of
            businesses worldwide.
          </p>
          <div className="mt-9 inline-flex items-center gap-2.5 rounded-full bg-card py-2.5 pl-4 pr-5 font-bold text-ink">
            <svg className="size-5" viewBox="0 0 24 24" aria-hidden="true">
              <path
                d="M13.976 9.15c-2.172-.806-3.356-1.426-3.356-2.409 0-.831.683-1.305 1.901-1.305 2.227 0 4.515.858 6.09 1.631l.89-5.494C18.252.975 15.697 0 12.165 0 9.667 0 7.589.654 6.104 1.872 4.56 3.147 3.757 4.992 3.757 7.218c0 4.039 2.467 5.76 6.476 7.219 2.585.92 3.445 1.574 3.445 2.583 0 .98-.846 1.573-2.344 1.573-1.91 0-4.898-.93-6.849-2.135l-.897 5.56C5.326 23.196 8.216 24 11.346 24c2.605 0 4.735-.635 6.275-1.837 1.677-1.309 2.522-3.248 2.522-5.627 0-4.118-2.502-5.834-6.167-7.386z"
                fill="#635BFF"
              />
            </svg>
            Secured by Stripe
          </div>
        </div>

        <ul className="self-center">
          {points.map((point) => (
            <li
              key={point.title}
              className="flex gap-5 border-dashed border-paper/30 py-7 not-first:border-t-2"
            >
              <IconDisc icon={point.icon} />
              <div>
                <h3 className="text-xl font-bold md:text-2xl">{point.title}</h3>
                <p className="mt-1.5 text-lg leading-relaxed text-orange-soft">
                  {point.description}
                </p>
              </div>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
