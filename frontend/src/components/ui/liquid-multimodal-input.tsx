"use client";

// AI Prompt Input by wensity (21st.dev "liquid-multimodal-input").
// Motion: lucide icons instead of tabler, lime instead of red, a `toolbar` slot in place of the model
// picker (aspect / duration live there), one reference video, and the box clears only when the submit succeeds.

import * as React from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Paperclip, Film, ArrowUp, X, FileVideo, Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";

export interface LiquidMultimodalInputProps {
  /** Placeholder text when empty */
  placeholder?: string;
  /** Maximum height in px before scrolling */
  maxHeight?: number;
  /** Accepted file MIME types */
  accept?: string;
  /** Most files that can be attached (default 1) */
  maxFiles?: number;
  /** Fired when user submits (Enter without Shift, or click). Resolve true to clear the box. */
  onSubmit?: (value: string, files: File[]) => Promise<boolean> | boolean | void;
  /** Fired on every text change */
  onChange?: (value: string) => void;
  /** Controls shown left of the send button (e.g. aspect and duration pickers) */
  toolbar?: React.ReactNode;
  /** Submitting: the send button spins and the box is read-only */
  busy?: boolean;
  /** Maximum characters */
  maxLength?: number;
  /** Text for the drop overlay */
  dropLabel?: string;
  /** Optional className for the outer container */
  className?: string;
}

type AttachedFile = { id: string; file: File; preview?: string };

const LIQUID_MATTE_NOISE = `url("data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='240' height='240'><filter id='n'><feTurbulence type='fractalNoise' baseFrequency='0.9' numOctaves='2' stitchTiles='stitch'/><feColorMatrix values='0 0 0 0 1 0 0 0 0 1 0 0 0 0 1 0 0 0 0.65 0'/></filter><rect width='100%25' height='100%25' filter='url(%23n)'/></svg>")`;

export function LiquidMultimodalInput({
  placeholder = "Ask anything, or drop files…",
  maxHeight = 250,
  accept = "video/*",
  maxFiles = 1,
  onSubmit,
  onChange,
  toolbar,
  busy = false,
  maxLength,
  dropLabel = "Dosyayı buraya bırak",
  className,
}: LiquidMultimodalInputProps) {
  const [value, setValue] = React.useState("");
  const [files, setFiles] = React.useState<AttachedFile[]>([]);
  const [dragOver, setDragOver] = React.useState(false);
  const taRef = React.useRef<HTMLTextAreaElement>(null);
  const fileInputRef = React.useRef<HTMLInputElement>(null);
  const dragCounter = React.useRef(0);

  React.useEffect(() => {
    const ta = taRef.current;
    if (!ta) return;
    ta.style.height = "auto";
    ta.style.height = Math.min(Math.max(ta.scrollHeight, 80), maxHeight) + "px";
  }, [value, maxHeight]);

  function addFiles(list: FileList | File[]) {
    if (maxFiles <= 0) return;
    const arr = Array.from(list).map((f) => ({
      id: crypto.randomUUID(),
      file: f,
      preview: f.type.startsWith("video/") || f.type.startsWith("image/") ? URL.createObjectURL(f) : undefined,
    }));
    setFiles((prev) => {
      const next = [...prev, ...arr];
      next.slice(0, Math.max(0, next.length - maxFiles)).forEach((f) => f.preview && URL.revokeObjectURL(f.preview));
      return next.slice(-maxFiles);
    });
  }

  function removeFile(id: string) {
    setFiles((prev) => {
      const f = prev.find((x) => x.id === id);
      if (f?.preview) URL.revokeObjectURL(f.preview);
      return prev.filter((x) => x.id !== id);
    });
  }

  async function submit() {
    if (busy || !value.trim()) return;
    const okay = await onSubmit?.(value, files.map((f) => f.file));
    if (okay === false) return;
    setValue("");
    files.forEach((f) => f.preview && URL.revokeObjectURL(f.preview));
    setFiles([]);
    if (taRef.current) taRef.current.style.height = "80px";
  }

  function handleKey(e: React.KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      void submit();
    }
  }

  function onDragEnter(e: React.DragEvent) {
    e.preventDefault();
    dragCounter.current++;
    if (e.dataTransfer.types.includes("Files")) setDragOver(true);
  }
  function onDragLeave(e: React.DragEvent) {
    e.preventDefault();
    dragCounter.current--;
    if (dragCounter.current === 0) setDragOver(false);
  }
  function onDrop(e: React.DragEvent) {
    e.preventDefault();
    dragCounter.current = 0;
    setDragOver(false);
    if (e.dataTransfer.files.length) addFiles(e.dataTransfer.files);
  }

  return (
    <div
      className={cn("w-full max-w-3xl", className)}
      onDragEnter={onDragEnter}
      onDragLeave={onDragLeave}
      onDragOver={(e) => e.preventDefault()}
      onDrop={onDrop}
      style={{ willChange: "transform" }}
    >
      <div className="relative w-full flex flex-col items-center">
        {/* Outer Aurora Glow (Drop target) */}
        <motion.div
          aria-hidden
          className="pointer-events-none absolute -inset-[2px] rounded-[30px] opacity-0 blur-[10px]"
          animate={{ opacity: dragOver ? 0.9 : 0 }}
          transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
          style={{
            background:
              "conic-gradient(from 0deg, #a8d400, #eaff9e, #a8d400, #6f8c00, #a8d400)",
            willChange: "opacity",
          }}
        />

        {/* Main Form Container */}
        <div
          className={cn(
            "group relative isolate flex w-full flex-col gap-2 overflow-hidden rounded-[28px] p-3 transition-all duration-150 ease-in-out",
            // Light Mode Styles
            "border border-black/[0.08] bg-[radial-gradient(ellipse_90%_70%_at_50%_-10%,#ffffff_0%,#f4f4f5_72%)] text-base",
            "shadow-[0_1px_2px_rgba(0,0,0,.06),0_8px_24px_-12px_rgba(0,0,0,.08)]",
            "hover:border-black/[0.12] focus-within:border-black/[0.14]",
            // Dark Mode Styles
            "dark:border-white/[0.06] dark:bg-[radial-gradient(ellipse_90%_70%_at_50%_-10%,#15151b_0%,#0a0a0b_72%)]",
            "dark:shadow-[0_1px_2px_rgba(0,0,0,.4),0_8px_24px_-12px_rgba(0,0,0,.6)]",
            "dark:hover:border-white/[0.12] dark:focus-within:border-white/[0.16]",
            // Active Drop Override
            dragOver && "border-[#d4ff3a]/45 dark:border-[#d4ff3a]/45"
          )}
        >
          <div
            aria-hidden
            className="pointer-events-none absolute inset-0 opacity-[0.04] mix-blend-overlay dark:opacity-[0.055]"
            style={{
              backgroundImage: LIQUID_MATTE_NOISE,
              backgroundSize: "240px 240px",
            }}
          />
          <div
            aria-hidden
            className="pointer-events-none absolute inset-0 bg-[linear-gradient(to_bottom,rgba(0,0,0,0.035)_0%,transparent_30%,transparent_72%,rgba(0,0,0,0.055)_100%)] dark:bg-[linear-gradient(to_bottom,rgba(0,0,0,0.12)_0%,transparent_28%,transparent_72%,rgba(0,0,0,0.22)_100%)]"
          />

          {/* Animated Gradient Thin Inner Edge (1px) */}
          <div
            aria-hidden
            className="lmi-border pointer-events-none absolute inset-0 z-10 rounded-[28px] opacity-50 transition-opacity duration-500 group-focus-within:opacity-100 group-hover:opacity-100"
            style={{
              padding: "1px",
              WebkitMask:
                "linear-gradient(#fff 0 0) content-box, linear-gradient(#fff 0 0)",
              WebkitMaskComposite: "xor",
              maskComposite: "exclude",
              background:
                "conic-gradient(from var(--lmi-angle, 0deg), transparent 65%, rgba(212,255,58,0.55) 80%, #eaff9e 95%, transparent 100%)",
            }}
          />
          <style>{`
            @property --lmi-angle {
              syntax: '<angle>';
              initial-value: 0deg;
              inherits: false;
            }
            .lmi-border {
              animation: lmi-spin 4s linear infinite;
            }
            @keyframes lmi-spin {
              to { --lmi-angle: 360deg; }
            }
            @media (prefers-reduced-motion: reduce) { .lmi-border { animation: none; } }
          `}</style>

          <div className="w-full min-w-0 relative z-20">
            <div className="relative grid w-full flex-1">

              {/* Attachments Gallery */}
              <AnimatePresence initial={false}>
                {files.length > 0 && (
                  <motion.div
                    initial={{ opacity: 0, height: 0 }}
                    animate={{ opacity: 1, height: "auto" }}
                    exit={{ opacity: 0, height: 0 }}
                    transition={{ duration: 0.2 }}
                    className="flex flex-wrap gap-3 px-2 pt-1 pb-4"
                  >
                    {files.map((f) => (
                      <motion.div
                        key={f.id}
                        layout
                        initial={{ opacity: 0, scale: 0.8 }}
                        animate={{ opacity: 1, scale: 1 }}
                        exit={{ opacity: 0, scale: 0.8 }}
                        transition={{ type: "spring", stiffness: 400, damping: 28 }}
                        className="group/file relative flex shrink-0 items-center justify-center"
                      >
                        {f.preview && f.file.type.startsWith("video/") ? (
                          // Video preview card: a muted looping thumbnail
                          <div className="relative h-20 w-32 overflow-hidden rounded-xl border border-black/5 shadow-sm dark:border-white/10">
                            <video src={f.preview} muted loop autoPlay playsInline className="h-full w-full object-cover" />
                            <span className="absolute bottom-1 left-1 max-w-[90%] truncate rounded bg-black/60 px-1.5 py-0.5 text-[10px] text-white">{f.file.name}</span>
                          </div>
                        ) : (
                          // File Preview Card
                          <div className="flex h-14 max-w-[160px] items-center gap-2 rounded-xl border border-black/5 bg-black/5 px-3 shadow-sm dark:border-white/10 dark:bg-white/5">
                            <FileVideo
                              size={20}
                              className="shrink-0 text-slate-400 dark:text-muted-foreground"
                            />
                            <span className="truncate text-xs font-medium text-slate-700 dark:text-foreground">
                              {f.file.name}
                            </span>
                          </div>
                        )}

                        {/* Floating Remove Button */}
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            removeFile(f.id);
                          }}
                          aria-label={`${f.file.name} kaldır`}
                          className={cn(
                            "absolute -right-2 -top-2 grid h-6 w-6 place-items-center rounded-full bg-slate-800 text-white shadow-md transition-all duration-200",
                            "opacity-70 hover:bg-red-600 hover:opacity-100 focus:opacity-100",
                            "dark:bg-slate-700 dark:hover:bg-red-600"
                          )}
                        >
                          <X size={14} strokeWidth={2.5} />
                        </button>
                      </motion.div>
                    ))}
                  </motion.div>
                )}
              </AnimatePresence>

              {/* Textarea */}
              <textarea
                ref={taRef}
                value={value}
                maxLength={maxLength}
                readOnly={busy}
                onChange={(e) => {
                  setValue(e.target.value);
                  onChange?.(e.target.value);
                }}
                onKeyDown={handleKey}
                placeholder={placeholder}
                aria-label="Video açıklaması"
                className="w-full resize-none bg-transparent px-3 py-1 text-[16px] leading-snug text-foreground outline-none placeholder:text-muted-foreground md:text-base"
                style={{ minHeight: "80px", maxHeight }}
              />
            </div>
          </div>

          {/* Toolbar Container */}
          <div className="relative z-20 flex flex-wrap items-center gap-1 mt-auto w-full px-1">
            <div className={cn("flex items-center gap-1", maxFiles <= 0 && "hidden")}>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                aria-label="Referans video ekle"
                title="Referans video ekle (isteğe bağlı)"
                className="grid h-8 w-8 place-items-center rounded-full text-slate-500 transition-colors hover:bg-black/5 hover:text-foreground dark:text-slate-400 dark:hover:bg-white/10 dark:hover:text-foreground"
              >
                <Paperclip size={18} />
              </button>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                aria-label="Referans video seç"
                className="grid h-8 w-8 place-items-center rounded-full text-slate-500 transition-colors hover:bg-black/5 hover:text-foreground dark:text-slate-400 dark:hover:bg-white/10 dark:hover:text-foreground"
              >
                <Film size={18} />
              </button>
              <input
                ref={fileInputRef}
                type="file"
                multiple={maxFiles > 1}
                accept={accept}
                hidden
                onChange={(e) => {
                  if (e.target.files?.length) addFiles(e.target.files);
                  e.target.value = "";
                }}
              />
            </div>

            <div className="ml-auto flex flex-wrap items-center gap-2">
              {toolbar}

              <motion.button
                type="button"
                onClick={() => void submit()}
                disabled={busy || !value.trim()}
                aria-label="Videoyu oluştur"
                whileTap={{ scale: 0.92 }}
                transition={{ type: "spring", stiffness: 400, damping: 22 }}
                className={cn(
                  "grid h-8 w-8 place-items-center rounded-full transition-all ml-1 shrink-0",
                  "bg-[#d4ff3a] text-[#0a0a0a] shadow-[0_2px_8px_-2px_rgba(212,255,58,0.4)]",
                  "hover:bg-[#c4ef2a] hover:shadow-[0_4px_12px_-2px_rgba(212,255,58,0.6)]",
                  "disabled:bg-slate-200 disabled:text-slate-400 disabled:shadow-none",
                  "dark:disabled:bg-white/10 dark:disabled:text-white/30"
                )}
                style={{ willChange: "transform" }}
              >
                {busy ? <Loader2 size={16} className="animate-spin" /> : <ArrowUp size={16} strokeWidth={2.5} />}
              </motion.button>
            </div>
          </div>

          {/* Drop overlay */}
          <AnimatePresence>
            {dragOver && (
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.18 }}
                className="pointer-events-none absolute inset-0 z-30 grid place-items-center rounded-[28px] bg-white/40 backdrop-blur-[2px] dark:bg-[#121212]/60"
                style={{ willChange: "opacity" }}
              >
                <div className="flex items-center gap-2 rounded-full border border-[#d4ff3a]/20 bg-white px-5 py-2.5 text-sm font-semibold text-[#5a7000] shadow-xl dark:border-[#d4ff3a]/30 dark:bg-[#1a1a1a] dark:text-[#d4ff3a]">
                  <Paperclip size={16} />
                  {dropLabel}
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>
    </div>
  );
}
