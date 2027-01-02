import { Reveal } from "./deli";

const steps = [
  {
    title: "Create an order",
    description:
      "Pick a restaurant and invite your friends with a QR code or link.",
  },
  {
    title: "Add your items",
    description: "Friends join and add what they want in real time.",
  },
  {
    title: "Split and settle",
    description:
      "AI scans the receipt. Everyone pays their fair share instantly.",
  },
];

export default function HowItWorks() {
  return (
    <section className="mx-auto max-w-[79rem] px-6 py-24 md:py-32">
      <h2 className="display text-[clamp(2.6rem,1.8rem+3vw,4.5rem)]">
        Three steps. <br className="sm:hidden" />
        Zero headaches.
      </h2>
      <p className="mt-5 max-w-[56ch] text-lg text-ink-2 md:text-xl">
        From restaurant to receipt, we handle the messy parts.
      </p>

      <Reveal className="mt-12 md:mt-16">
        {/* One deli ticket, perforated between the steps. */}
        <ol className="grid rounded-[21px] border-2 border-b-[7px] border-ink bg-card md:grid-cols-3">
          {steps.map((step, i) => (
            <li
              key={step.title}
              className="relative border-dashed border-ink/40 p-7 not-first:border-t-2 md:p-9 md:not-first:border-l-2 md:not-first:border-t-0"
            >
              <span className="display block text-[6.5rem] leading-[0.85] text-orange md:text-[8.5rem]">
                {i + 1}
              </span>
              <h3 className="mt-6 text-2xl font-bold tracking-tight">
                {step.title}
              </h3>
              <p className="mt-2 max-w-[32ch] text-lg leading-relaxed text-ink-2">
                {step.description}
              </p>
            </li>
          ))}
        </ol>
      </Reveal>
    </section>
  );
}
