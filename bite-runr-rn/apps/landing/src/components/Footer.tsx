import WaitlistForm from "./WaitlistForm";
import { Wordmark } from "./deli";

type FooterProps = {
  waitlistEnabled: boolean;
};

export default function Footer({ waitlistEnabled }: FooterProps) {
  return (
    <footer>
      <section
        className="on-orange torn-bottom relative z-10 bg-orange [--sheet:var(--color-orange)] [--tooth:16px]"
        id="early-access"
      >
        <div className="mx-auto grid max-w-[79rem] items-center gap-10 px-6 py-20 md:py-28 lg:grid-cols-[auto_1fr] lg:gap-20">
          <img
            src="/logo.svg"
            alt=""
            className="-ml-6 w-60 md:w-80 lg:w-[26rem]"
          />
          <div>
            <h2 className="display text-[clamp(2.6rem,1.8rem+3vw,4.5rem)]">
              Ready to simplify group orders?
            </h2>
            <p className="mb-9 mt-6 max-w-[42ch] text-lg font-medium leading-relaxed md:text-xl">
              Coming soon. Be the first to know when BiteRunr launches. Early
              access members get exclusive perks.
            </p>
            <div className="max-w-[30rem]">
              <WaitlistForm enabled={waitlistEnabled} />
            </div>
          </div>
        </div>
      </section>

      <div className="mx-auto flex max-w-[79rem] flex-col items-center justify-between gap-4 px-6 pb-10 pt-16 md:flex-row">
        <Wordmark className="text-4xl" />
        <p className="text-sm text-ink-3">
          &copy; 2026 RunrStudios. All rights reserved.
        </p>
      </div>
    </footer>
  );
}
