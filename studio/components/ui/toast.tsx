"use client";

import type { CSSProperties } from "react";
import { useTheme } from "next-themes";
import { CircleAlert, CircleCheck, Info, TriangleAlert } from "lucide-react";
import { Toaster as Sonner, toast, type ToasterProps } from "sonner";
import { Spinner } from "@/components/ui/spinner";

function Toaster({ ...props }: ToasterProps) {
  const { theme = "system" } = useTheme();
  return (
    <Sonner
      theme={theme as ToasterProps["theme"]}
      className="toaster group"
      gap={10}
      icons={{
        success: <CircleCheck className="size-4 text-success" />,
        info: <Info className="size-4 text-info" />,
        warning: <TriangleAlert className="size-4 text-warning-text" />,
        error: <CircleAlert className="size-4 text-destructive" />,
        loading: <Spinner />,
      }}
      style={
        {
          "--normal-bg": "color-mix(in oklch, var(--card) 72%, transparent)",
          "--normal-text": "var(--foreground)",
          "--normal-border": "var(--fenix-material-rim)",
          "--border-radius": "var(--radius-xl)",
        } as CSSProperties
      }
      toastOptions={{
        classNames: {
          toast:
            "!font-sans !shadow-lg backdrop-blur-[16px] backdrop-saturate-150 [&_[data-title]]:!text-body-sm [&_[data-title]]:!font-medium [&_[data-description]]:!text-footnote [&_[data-description]]:!text-muted-foreground",
          actionButton: "!rounded-md !bg-primary !text-primary-foreground",
          cancelButton: "!rounded-md !bg-muted !text-foreground",
        },
      }}
      {...props}
    />
  );
}

export { toast, Toaster };
