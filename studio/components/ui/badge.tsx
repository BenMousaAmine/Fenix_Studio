import type { ComponentProps } from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const badgeVariants = cva(
  "inline-flex w-fit shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border border-transparent font-medium [&_svg]:pointer-events-none [&_svg]:size-3 [&_svg]:shrink-0",
  {
    variants: {
      variant: {
        primary: "bg-primary text-primary-foreground",
        soft: "bg-info-soft text-info-text",
        info: "bg-info-soft text-info-text",
        secondary: "bg-secondary text-secondary-foreground",
        outline: "border-border text-foreground",
        success: "bg-success-soft text-success-text",
        warning: "bg-warning-soft text-warning-text",
        danger: "bg-danger-soft text-danger-text",
      },
      appearance: {
        soft: "",
        solid: "",
        outline: "bg-transparent",
        glass: "border-[var(--m-rim)] bg-[var(--m-bg)] text-foreground",
      },
      size: {
        sm: "h-5 px-2 text-caption",
        md: "h-6 px-2.5 text-footnote",
        lg: "h-7 px-3 text-body-sm [&_svg]:size-3.5",
      },
      shape: {
        pill: "",
        square: "rounded-md",
      },
    },
    compoundVariants: [
      { variant: ["soft", "info"], appearance: "solid", className: "bg-info text-info-foreground" },
      { variant: "success", appearance: "solid", className: "bg-success text-success-foreground" },
      { variant: "warning", appearance: "solid", className: "bg-warning text-warning-foreground" },
      { variant: "danger", appearance: "solid", className: "bg-destructive text-destructive-foreground" },
      { variant: ["soft", "info"], appearance: "outline", className: "border-fenix-blue-7 text-info-text" },
      { variant: "success", appearance: "outline", className: "border-fenix-green-7 text-success-text" },
      { variant: "warning", appearance: "outline", className: "border-fenix-amber-7 text-warning-text" },
      { variant: "danger", appearance: "outline", className: "border-fenix-red-7 text-danger-text" },
      { variant: ["primary", "secondary"], appearance: "outline", className: "border-border text-foreground" },
      { variant: ["soft", "info"], appearance: "glass", className: "text-info-text" },
      { variant: "success", appearance: "glass", className: "text-success-text" },
      { variant: "warning", appearance: "glass", className: "text-warning-text" },
      { variant: "danger", appearance: "glass", className: "text-danger-text" },
    ],
    defaultVariants: {
      variant: "soft",
      appearance: "soft",
      size: "md",
      shape: "pill",
    },
  },
);

type BadgeProps = ComponentProps<"span"> &
  VariantProps<typeof badgeVariants> & {
    dot?: boolean;
  };

function Badge({ className, variant, appearance, size, shape, dot = false, children, ...props }: BadgeProps) {
  return (
    <span data-slot="badge" data-material={appearance === "glass" ? "frosted-thin" : undefined} className={cn(badgeVariants({ variant, appearance, size, shape }), className)} {...props}>
      {dot && <span aria-hidden="true" className="size-1.5 rounded-full bg-current" />}
      {children}
    </span>
  );
}

export { Badge, badgeVariants };
