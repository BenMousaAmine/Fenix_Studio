import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

type LoaderProps = {
  label?: string;
  className?: string;
};

type LoaderFrameProps = LoaderProps & {
  name: string;
  children: ReactNode;
};

function LoaderFrame({ name, label, className, children }: LoaderFrameProps) {
  return (
    <div role="status" data-slot="loader" data-loader={name} className={cn("fenix-loader inline-flex flex-col items-center gap-4 text-center", className)}>
      <div aria-hidden="true" className="@container relative aspect-[5/3] w-[var(--loader-size,10rem)]">
        {children}
      </div>
      <p className="text-footnote text-muted-foreground">{label}</p>
    </div>
  );
}

export { LoaderFrame };
export type { LoaderProps };
