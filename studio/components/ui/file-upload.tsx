"use client";

import { useEffect, useId, useRef, useState, type DragEvent, type ReactNode } from "react";
import { AnimatePresence, motion } from "motion/react";
import { CircleAlert, CircleCheck, FileText, RotateCcw, UploadCloud, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { spring } from "@/lib/motion";
import { Button } from "@/components/ui/button";

type UploadStatus = "uploading" | "done" | "error";

export type UploadItem = {
  id: string;
  file: File;
  progress: number;
  status: UploadStatus;
  error?: string;
  preview?: string;
};

type Uploader = (file: File, onProgress: (progress: number) => void) => Promise<void>;

type FileUploadProps = {
  accept?: ReadonlyArray<string>;
  maxSize?: number;
  multiple?: boolean;
  maxFiles?: number;
  upload?: Uploader;
  onChange?: (items: Array<UploadItem>) => void;
  label?: string;
  hint?: ReactNode;
  dropLabel?: string;
  browse?: ReactNode;
  className?: string;
};

const sizeFormat = new Intl.NumberFormat("en-US", { maximumFractionDigits: 1 });

function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${sizeFormat.format(bytes / 1024)} KB`;
  return `${sizeFormat.format(bytes / 1024 / 1024)} MB`;
}

const simulatedUpload: Uploader = (file, onProgress) =>
  new Promise((resolve, reject) => {
    let progress = 0;
    const step = Math.max(4, Math.min(22, 4_000_000 / Math.max(file.size, 1)));
    const timer = window.setInterval(() => {
      progress = Math.min(100, progress + step);
      onProgress(progress);
      if (progress >= 100) {
        window.clearInterval(timer);
        if (/error/i.test(file.name)) reject(new Error("The server rejected the file"));
        else resolve();
      }
    }, 120);
  });

function matches(file: File, accept: ReadonlyArray<string>): boolean {
  if (!accept.length) return true;
  const name = file.name.toLowerCase();
  return accept.some((rule) => {
    const value = rule.toLowerCase().trim();
    if (value.startsWith(".")) return name.endsWith(value);
    if (value.endsWith("/*")) return file.type.startsWith(value.slice(0, -1));
    return file.type === value;
  });
}

function FileUpload({ accept = [], maxSize, multiple = true, maxFiles, upload = simulatedUpload, onChange, label = "Drag files here", hint, dropLabel = "Drop to upload", browse, className }: FileUploadProps) {
  const inputId = useId();
  const [items, setItems] = useState<Array<UploadItem>>([]);
  const [dragging, setDragging] = useState(false);
  const counter = useRef(0);
  const previews = useRef(new Set<string>());

  useEffect(() => {
    const urls = previews.current;
    return () => urls.forEach((url) => URL.revokeObjectURL(url));
  }, []);

  const onChangeRef = useRef(onChange);

  useEffect(() => {
    onChangeRef.current = onChange;
  });

  useEffect(() => {
    onChangeRef.current?.(items);
  }, [items]);

  const start = (item: UploadItem) => {
    setItems((current) => current.map((entry) => (entry.id === item.id ? { ...entry, status: "uploading", progress: 0, error: undefined } : entry)));
    upload(item.file, (progress) => setItems((current) => current.map((entry) => (entry.id === item.id ? { ...entry, progress } : entry))))
      .then(() => setItems((current) => current.map((entry) => (entry.id === item.id ? { ...entry, status: "done", progress: 100 } : entry))))
      .catch((error: unknown) =>
        setItems((current) => current.map((entry) => (entry.id === item.id ? { ...entry, status: "error", error: error instanceof Error ? error.message : "Upload failed" } : entry))),
      );
  };

  const add = (files: FileList | null) => {
    if (!files?.length) return;
    const room = maxFiles ? Math.max(0, maxFiles - items.length) : Infinity;
    const chosen = Array.from(files).slice(0, multiple ? room : 1);
    const created = chosen.map((file, index) => {
      const id = `${Date.now()}-${index}-${file.name}`;
      const tooBig = maxSize !== undefined && file.size > maxSize;
      const wrongType = !matches(file, accept);
      const preview = file.type.startsWith("image/") && !tooBig && !wrongType ? URL.createObjectURL(file) : undefined;
      if (preview) previews.current.add(preview);
      const error = wrongType ? "Unsupported file type" : tooBig && maxSize ? `Exceeds ${formatSize(maxSize)}` : undefined;
      return { id, file, progress: 0, status: error ? "error" : "uploading", error, preview } satisfies UploadItem;
    });
    setItems((current) => (multiple ? [...current, ...created] : created));
    created.filter((item) => item.status === "uploading").forEach(start);
  };

  const remove = (id: string) => {
    setItems((current) => {
      const target = current.find((entry) => entry.id === id);
      if (target?.preview) {
        URL.revokeObjectURL(target.preview);
        previews.current.delete(target.preview);
      }
      return current.filter((entry) => entry.id !== id);
    });
  };

  const onDragEnter = (event: DragEvent<HTMLLabelElement>) => {
    event.preventDefault();
    counter.current += 1;
    setDragging(true);
  };

  const onDragLeave = (event: DragEvent<HTMLLabelElement>) => {
    event.preventDefault();
    counter.current = Math.max(0, counter.current - 1);
    if (counter.current === 0) setDragging(false);
  };

  const onDrop = (event: DragEvent<HTMLLabelElement>) => {
    event.preventDefault();
    counter.current = 0;
    setDragging(false);
    add(event.dataTransfer.files);
  };

  const full = maxFiles !== undefined && items.length >= maxFiles;
  const rules = [accept.length ? accept.join(", ") : null, maxSize ? `up to ${formatSize(maxSize)}` : null, maxFiles ? `max ${maxFiles} ${maxFiles === 1 ? "file" : "files"}` : null].filter(Boolean).join(" · ");

  return (
    <div data-slot="file-upload" className={cn("flex flex-col gap-3", className)}>
      <label
        htmlFor={inputId}
        data-dragging={dragging || undefined}
        data-disabled={full || undefined}
        onDragEnter={onDragEnter}
        onDragOver={(event) => event.preventDefault()}
        onDragLeave={onDragLeave}
        onDrop={onDrop}
        className="group/drop relative flex cursor-pointer flex-col items-center justify-center gap-3 rounded-2xl border border-dashed border-input bg-muted/30 px-6 py-10 text-center transition-[border-color,background-color] duration-150 hover:border-fenix-gray-8 hover:bg-muted/50 has-[input:focus-visible]:border-ring has-[input:focus-visible]:ring-3 has-[input:focus-visible]:ring-ring/40 data-dragging:border-primary data-dragging:bg-fenix-blue-2 data-disabled:pointer-events-none data-disabled:opacity-[var(--fenix-opacity-disabled)]"
      >
        <span className="flex size-12 items-center justify-center rounded-2xl bg-card text-primary shadow-sm ring-1 ring-border transition-transform duration-[var(--fenix-duration-snappy)] ease-spring group-data-dragging/drop:-translate-y-1 group-data-dragging/drop:scale-110 motion-reduce:transform-none">
          <UploadCloud className="size-5" aria-hidden="true" />
        </span>
        <span className="flex flex-col gap-1">
          <span className="text-body-sm font-medium">{dragging ? dropLabel : label}</span>
          {browse === undefined ? (
            <span className="text-footnote text-muted-foreground">
              or <span className="font-medium text-primary underline-offset-4 group-hover/drop:underline">browse files</span>
            </span>
          ) : (
            browse
          )}
          {(hint || rules) && <span className="text-caption text-muted-foreground">{hint ?? rules}</span>}
        </span>
        <input
          id={inputId}
          type="file"
          multiple={multiple}
          accept={accept.join(",") || undefined}
          disabled={full}
          onChange={(event) => {
            add(event.target.files);
            event.target.value = "";
          }}
          className="sr-only"
        />
      </label>
      <ul className="flex flex-col gap-2" aria-label="Uploaded files" aria-live="polite">
        <AnimatePresence initial={false}>
          {items.map((item) => (
            <motion.li
              key={item.id}
              layout
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.98 }}
              transition={spring.snappy}
              className={cn("flex items-center gap-3 rounded-xl border bg-card p-2.5 pr-2", item.status === "error" ? "border-fenix-red-7" : "border-border")}
            >
              <span className="flex size-10 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-muted text-muted-foreground">
                {item.preview ? <img src={item.preview} alt="" className="size-full object-cover" /> : <FileText className="size-4.5" aria-hidden="true" />}
              </span>
              <span className="flex min-w-0 flex-1 flex-col gap-1">
                <span className="flex items-center justify-between gap-2 text-body-sm">
                  <span className="truncate font-medium">{item.file.name}</span>
                  <span className="shrink-0 text-caption tabular-nums text-muted-foreground">
                    {item.status === "uploading" ? `${Math.round(item.progress)}%` : formatSize(item.file.size)}
                  </span>
                </span>
                {item.status === "error" ? (
                  <span className="flex items-center gap-1 text-caption text-danger-text">
                    <CircleAlert className="size-3.5" aria-hidden="true" />
                    {item.error}
                  </span>
                ) : item.status === "done" ? (
                  <span className="flex items-center gap-1 text-caption text-success-text">
                    <CircleCheck className="size-3.5" aria-hidden="true" />
                    Uploaded
                  </span>
                ) : (
                  <span className="h-1 overflow-hidden rounded-full bg-fenix-gray-5" role="progressbar" aria-label={`Uploading ${item.file.name}`} aria-valuenow={Math.round(item.progress)} aria-valuemin={0} aria-valuemax={100}>
                    <span className="block h-full rounded-full bg-primary transition-[width] duration-150" style={{ width: `${item.progress}%` }} />
                  </span>
                )}
              </span>
              {item.status === "error" && item.error && !/Unsupported|Exceeds/.test(item.error) && (
                <Button variant="ghost" size="icon-sm" aria-label={`Retry ${item.file.name}`} onClick={() => start(item)}>
                  <RotateCcw />
                </Button>
              )}
              <Button variant="ghost" size="icon-sm" aria-label={`Remove ${item.file.name}`} onClick={() => remove(item.id)}>
                <X />
              </Button>
            </motion.li>
          ))}
        </AnimatePresence>
      </ul>
    </div>
  );
}

export { FileUpload, formatSize };
