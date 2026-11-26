"use client";

// Animated Progress Stepper by shadcnspace (21st.dev "stepper-03").
// Motion: controlled (the page passes the active step), no back/next buttons or content panel,
// framer-motion instead of motion/react, lime, an error state on the active step.

import { motion, AnimatePresence, useReducedMotion } from "framer-motion";
import { Check, X, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

export interface Step {
  title: string;
  icon: LucideIcon;
}

export function ProgressStepper({
  steps,
  activeStep,
  failed = false,
  className,
}: {
  steps: Step[];
  /** index of the running step; steps.length = all done */
  activeStep: number;
  failed?: boolean;
  className?: string;
}) {
  const prefersReducedMotion = useReducedMotion();
  const last = steps.length - 1;
  const progress = Math.min(activeStep, last) / last;
  const inset = `${50 / steps.length}%`;

  return (
    <div className={cn("relative w-full", className)}>
      <div className="absolute top-5 h-0.5 bg-white/10" style={{ left: inset, right: inset }} />
      <motion.div
        className="absolute top-5 h-0.5 origin-left bg-[#D1FE17]"
        style={{ left: inset, right: inset }}
        initial={false}
        animate={{ scaleX: progress }}
        transition={{ type: "spring", stiffness: 120, damping: 20 }}
      />
      <motion.span
        className="absolute size-2 rounded-full bg-[#D1FE17]"
        style={{ top: 21, x: "-50%", y: "-50%" }}
        initial={false}
        animate={{ left: `${50 / steps.length + progress * (100 - 100 / steps.length)}%` }}
        transition={{ type: "spring", stiffness: 160, damping: 24 }}
      />
      <div className="relative flex items-start justify-between">
        {steps.map((step, index) => {
          const isActive = index === activeStep;
          const isCompleted = index < activeStep;
          const isFailed = failed && isActive;
          return (
            <div key={step.title} className="flex flex-1 flex-col items-center gap-2">
              <div
                aria-current={isActive ? "step" : undefined}
                className="relative z-10 flex size-10 items-center justify-center rounded-full"
              >
                <span
                  className={cn(
                    "absolute inset-0 rounded-full transition-colors duration-300",
                    isFailed ? "bg-red-500/90" : isCompleted || isActive ? "bg-[#D1FE17]" : "bg-white/[0.08]",
                  )}
                />
                {isActive && !isFailed && !prefersReducedMotion && (
                  <motion.span
                    className="absolute inset-0 rounded-full ring-2 ring-[#D1FE17]/50"
                    initial={{ scale: 1, opacity: 1 }}
                    animate={{ scale: [1, 1.45, 1], opacity: [1, 0.2, 1] }}
                    transition={{ duration: 2.2, repeat: Infinity, repeatType: "mirror", ease: "easeInOut" }}
                  />
                )}
                <motion.div
                  className="relative flex items-center justify-center"
                  animate={{ scale: isActive ? 1.1 : 1 }}
                  transition={{ type: "spring", stiffness: 320, damping: 18 }}
                >
                  <AnimatePresence mode="wait" initial={false}>
                    {isCompleted || isFailed ? (
                      <motion.span
                        key={isFailed ? "x" : "check"}
                        initial={{ scale: 0, rotate: -90, opacity: 0 }}
                        animate={{ scale: 1, rotate: 0, opacity: 1 }}
                        exit={{ scale: 0, rotate: 90, opacity: 0 }}
                        transition={{ type: "spring", stiffness: 400, damping: 22 }}
                        className={cn("flex items-center justify-center", isFailed ? "text-white" : "text-[#131313]")}
                      >
                        {isFailed ? <X className="size-5" strokeWidth={3} /> : <Check className="size-5" strokeWidth={3} />}
                      </motion.span>
                    ) : (
                      <motion.span
                        key="icon"
                        initial={{ scale: 0, opacity: 0 }}
                        animate={{ scale: 1, opacity: 1 }}
                        exit={{ scale: 0, opacity: 0 }}
                        transition={{ type: "spring", stiffness: 400, damping: 22 }}
                        className="flex items-center justify-center"
                      >
                        <step.icon className={cn("size-5", isActive ? "text-[#131313]" : "text-neutral-500")} />
                      </motion.span>
                    )}
                  </AnimatePresence>
                </motion.div>
              </div>
              <span
                className={cn(
                  "text-center text-[11.5px] font-medium transition-colors duration-300",
                  isActive || isCompleted ? "text-white" : "text-neutral-500",
                )}
              >
                {step.title}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export default ProgressStepper;
