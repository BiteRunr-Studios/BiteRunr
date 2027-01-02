import { motion } from "framer-motion";

interface SplashIntroProps {
  onComplete: () => void;
}

/** The app icon as a full sheet, torn off upward to show the page. */
export default function SplashIntro({ onComplete }: SplashIntroProps) {
  return (
    <motion.div
      className="torn-bottom pointer-events-none fixed inset-0 z-50 flex items-center justify-center bg-orange [--sheet:var(--color-orange)] [--tooth:20px]"
      initial={{ y: 0 }}
      animate={{ y: "-110%" }}
      transition={{ duration: 0.6, delay: 0.7, ease: [0.7, 0, 0.3, 1] }}
      onAnimationComplete={onComplete}
    >
      <motion.img
        src="/logo.svg"
        alt=""
        className="w-56 md:w-72"
        initial={{ scale: 0.8, rotate: -8 }}
        animate={{ scale: 1, rotate: 0 }}
        transition={{ type: "spring", stiffness: 260, damping: 16 }}
      />
    </motion.div>
  );
}
