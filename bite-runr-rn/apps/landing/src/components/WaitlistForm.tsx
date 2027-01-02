import { useState, type FormEvent } from "react";
import { useAction } from "convex/react";
import { makeFunctionReference } from "convex/server";
import { motion, AnimatePresence } from "framer-motion";
import { CheckCircle, Loader2 } from "lucide-react";

const joinWaitlistReference = makeFunctionReference<
  "action",
  { email: string },
  { alreadyJoined: boolean }
>("waitlist:join");

type WaitlistFormProps = {
  enabled: boolean;
};

export default function WaitlistForm({ enabled }: WaitlistFormProps) {
  if (!enabled) {
    return (
      <div className="w-full rounded-2xl border-[1.5px] border-ink/30 bg-card px-5 py-4">
        <p className="font-bold">Waitlist signup is temporarily unavailable.</p>
        <p className="mt-1 text-sm text-ink-3">
          Add <code className="font-mono">VITE_CONVEX_URL</code> to the Railway
          service variables and redeploy to enable submissions.
        </p>
      </div>
    );
  }

  return <ConfiguredWaitlistForm />;
}

function ConfiguredWaitlistForm() {
  const joinWaitlist = useAction(joinWaitlistReference);
  const [email, setEmail] = useState("");
  const [status, setStatus] = useState<
    "idle" | "loading" | "success" | "already" | "error"
  >(() => (localStorage.getItem("biterunr_waitlist") ? "success" : "idle"));

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!email.trim()) return;

    setStatus("loading");
    try {
      const result = await joinWaitlist({ email: email.trim().toLowerCase() });
      localStorage.setItem("biterunr_waitlist", "true");
      setStatus(result.alreadyJoined ? "already" : "success");
    } catch {
      setStatus("error");
    }
  };

  const submitted = status === "success" || status === "already";

  return (
    <div className="w-full">
      <AnimatePresence mode="wait">
        {submitted ? (
          <motion.div
            key="success"
            role="status"
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            className="flex items-center gap-4 rounded-2xl border-2 border-ink bg-mint-soft px-5 py-4 text-ink"
          >
            <CheckCircle className="size-8 shrink-0 text-mint-ink" />
            <div>
              <p className="text-lg font-bold">
                {status === "already"
                  ? "You're already on the list!"
                  : "You're on the list!"}
              </p>
              <p className="text-ink-2">
                We'll notify you when BiteRunr launches.
              </p>
            </div>
          </motion.div>
        ) : (
          <motion.form
            key="form"
            onSubmit={handleSubmit}
            className="flex flex-col gap-3 sm:flex-row"
            initial={{ opacity: 1 }}
            exit={{ opacity: 0, scale: 0.95 }}
          >
            <input
              type="email"
              required
              autoComplete="email"
              aria-label="Email"
              placeholder="Enter your email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="h-[60px] min-w-0 rounded-[13px] border-2 border-ink bg-card px-5 text-lg font-medium text-ink placeholder:text-ink-3 sm:flex-1"
            />
            <button
              type="submit"
              disabled={status === "loading"}
              className="button"
            >
              {status === "loading" ? (
                <Loader2
                  className="mx-auto size-5 animate-spin"
                  aria-label="Joining"
                />
              ) : (
                "Join waitlist"
              )}
            </button>
          </motion.form>
        )}
      </AnimatePresence>

      {status === "error" && (
        <p
          role="alert"
          className="mt-3 rounded-[10px] bg-coral-soft px-4 py-2.5 font-semibold text-coral-ink"
        >
          Something went wrong. Please try again.
        </p>
      )}
    </div>
  );
}
