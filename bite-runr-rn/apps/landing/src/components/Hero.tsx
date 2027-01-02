import { motion } from "framer-motion";
import { Check } from "lucide-react";
import WaitlistForm from "./WaitlistForm";
import { Avatar, Receipt, Wordmark, type Person } from "./deli";

const DELAY = 0.9; // the splash sheet is lifting by now

type HeroProps = {
  waitlistEnabled: boolean;
};

const items: { name: string; price: string; people: Person[] }[] = [
  { name: "Pad thai", price: "13.00", people: ["Maya"] },
  { name: "Green curry", price: "15.00", people: ["Jon"] },
  { name: "Basil fried rice", price: "12.00", people: ["Sam"] },
  { name: "Tom yum soup", price: "11.00", people: ["You"] },
  {
    name: "Spring rolls",
    price: "8.00",
    people: ["Maya", "Jon", "Sam", "You"],
  },
];

export default function Hero({ waitlistEnabled }: HeroProps) {
  return (
    <section className="grid lg:min-h-svh lg:grid-cols-[1.15fr_1fr]">
      <div className="flex flex-col px-6 pb-16 pt-6 lg:pb-12 lg:pl-[max(3rem,calc((100vw-76rem)/2))] lg:pr-0">
        <header className="flex items-center gap-4">
          <Wordmark className="text-[2.6rem]" />
          <div className="checks flex-1" />
        </header>

        <div className="flex flex-1 flex-col justify-center pt-14 lg:pr-16 lg:pt-8">
          <h1 className="display text-[clamp(3.1rem,1.6rem+5.2vw,6.1rem)]">
            Group food orders, simplified.
          </h1>
          <p className="mt-6 max-w-[34ch] text-xl leading-relaxed text-ink-2">
            Order together. Split fairly. No more awkward math.
          </p>
          <div className="mt-9 max-w-[30rem]">
            <WaitlistForm enabled={waitlistEnabled} />
          </div>
        </div>
      </div>

      <div className="relative flex items-center justify-center bg-orange px-6 py-20 lg:justify-start lg:px-0">
        <div
          className="relative w-full max-w-[25rem] rotate-[3deg] lg:-ml-10 xl:max-w-[28rem]"
          role="img"
          aria-label="A scanned receipt from Thai Palace with each item matched to the person who ordered it. Maya has paid her $15.00 share."
        >
          <motion.div
            className="bitten pb-[23px] pt-[9px]"
            initial={{ clipPath: "inset(0 0 100% 0)" }}
            animate={{ clipPath: "inset(0 0 0% 0)" }}
            transition={{ duration: 1.1, delay: DELAY, ease: "easeInOut" }}
          >
            <Receipt className="drop-shadow-[0_14px_0_var(--color-ink)]">
              <p className="display pr-20 pt-2 text-[2rem]">Thai Palace</p>
              <p className="mt-1.5 font-mono text-[13px] font-medium text-ink-3">
                5 items, 4 people
              </p>
              <ul className="rule mt-8">
                {items.map((item) => (
                  <li
                    key={item.name}
                    className="flex items-center gap-3 border-b border-ink/15 py-2.5 font-semibold"
                  >
                    <span className="flex-1">{item.name}</span>
                    <span className="flex -space-x-2.5">
                      {item.people.map((name) => (
                        <Avatar
                          key={name}
                          name={name}
                          className="ring-2 ring-card"
                        />
                      ))}
                    </span>
                    <span className="w-14 text-right font-mono text-[15px]">
                      {item.price}
                    </span>
                  </li>
                ))}
              </ul>
              <div className="flex items-baseline justify-between pb-10 pt-4">
                <span className="display text-2xl">Total</span>
                <span className="font-mono text-xl font-bold">$59.00</span>
              </div>
            </Receipt>
          </motion.div>

          <motion.div
            className="absolute -bottom-3 -left-3 flex -rotate-[7deg] items-center gap-3 rounded-[13px] border-2 border-b-[7px] border-ink bg-mint py-2.5 pl-3 pr-5 sm:-left-8"
            initial={{ opacity: 0, scale: 1.5 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{
              delay: DELAY + 1.15,
              type: "spring",
              stiffness: 420,
              damping: 22,
            }}
          >
            <Check className="size-6" strokeWidth={3.5} />
            <span className="text-lg font-bold">Maya paid $15.00</span>
          </motion.div>
        </div>
      </div>
    </section>
  );
}
