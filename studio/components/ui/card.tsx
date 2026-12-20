import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

type CardMaterial = "solid" | "tinted" | "frosted-thin" | "frosted-regular" | "frosted-thick" | "liquid-regular" | "liquid-clear";

type CardVariant = "default" | "outline" | "elevated" | "dashed";

const cardVariants: Record<CardVariant, string> = {
  default: "",
  outline: "shadow-none",
  elevated: "border-transparent shadow-lg",
  dashed: "border-dashed bg-transparent shadow-none",
};

type CardProps = ComponentProps<"div"> & {
  material?: CardMaterial;
  variant?: CardVariant;
  interactive?: boolean;
};

function Card({ className, material = "solid", variant = "default", interactive = false, ...props }: CardProps) {
  return (
    <div
      data-slot="card"
      data-material={material}
      data-variant={variant}
      data-refraction={material.startsWith("liquid") ? "auto" : undefined}
      data-interactive={interactive || undefined}
      className={cn(
        "flex flex-col gap-5 rounded-2xl py-5 shadow-xs",
        cardVariants[variant],
        interactive &&
          "transition-[translate,box-shadow] duration-[var(--fenix-duration-snappy)] ease-spring hover:-translate-y-0.5 hover:shadow-md motion-reduce:hover:translate-y-0",
        className,
      )}
      {...props}
    />
  );
}

function CardHeader({ className, ...props }: ComponentProps<"div">) {
  return (
    <div
      data-slot="card-header"
      className={cn("grid auto-rows-min grid-rows-[auto_auto] items-start gap-1 px-5 has-data-[slot=card-action]:grid-cols-[1fr_auto]", className)}
      {...props}
    />
  );
}

function CardTitle({ className, ...props }: ComponentProps<"div">) {
  return <div data-slot="card-title" className={cn("text-title-sm", className)} {...props} />;
}

function CardDescription({ className, ...props }: ComponentProps<"div">) {
  return <div data-slot="card-description" className={cn("text-body-sm text-muted-foreground", className)} {...props} />;
}

function CardAction({ className, ...props }: ComponentProps<"div">) {
  return <div data-slot="card-action" className={cn("col-start-2 row-span-2 row-start-1 self-start justify-self-end", className)} {...props} />;
}

function CardContent({ className, ...props }: ComponentProps<"div">) {
  return <div data-slot="card-content" className={cn("px-5", className)} {...props} />;
}

function CardFooter({ className, ...props }: ComponentProps<"div">) {
  return <div data-slot="card-footer" className={cn("flex items-center gap-2 px-5", className)} {...props} />;
}

export { Card, CardAction, CardContent, CardDescription, CardFooter, CardHeader, CardTitle };
