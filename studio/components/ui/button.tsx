import { Button as ButtonPrimitive } from "@base-ui/react/button";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";
import { Spinner } from "@/components/ui/spinner";

const buttonVariants = cva(
  "fenix-press group/button relative inline-flex shrink-0 select-none items-center justify-center gap-2 whitespace-nowrap rounded-lg border border-transparent font-medium outline-none focus-visible:ring-3 focus-visible:ring-ring/50 disabled:pointer-events-none disabled:opacity-[var(--fenix-opacity-disabled)] aria-invalid:ring-3 aria-invalid:ring-destructive/25 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
  {
    variants: {
      variant: {
        primary: "bg-primary text-primary-foreground shadow-xs hover:bg-fenix-blue-10",
        soft: "bg-fenix-blue-3 text-fenix-blue-11 hover:bg-fenix-blue-4 aria-expanded:bg-fenix-blue-4",
        secondary: "bg-secondary text-secondary-foreground hover:bg-fenix-gray-5",
        outline: "border-border bg-card text-foreground shadow-xs hover:bg-accent aria-expanded:bg-accent",
        ghost: "text-foreground hover:bg-accent aria-expanded:bg-accent",
        destructive: "bg-destructive text-destructive-foreground shadow-xs hover:bg-fenix-red-11",
        "destructive-soft": "bg-danger-soft text-danger-text hover:bg-fenix-red-6/40",
        glass: "text-foreground hover:brightness-105",
        link: "h-auto rounded-sm px-0 text-primary underline-offset-4 hover:underline",
      },
      size: {
        xs: "h-7 rounded-md px-2.5 text-caption [&_svg:not([class*='size-'])]:size-3.5",
        sm: "h-8 rounded-md px-3 text-footnote",
        md: "h-9 px-3.5 text-body-sm",
        lg: "h-11 rounded-xl px-5 text-body",
        xl: "h-13 rounded-2xl px-7 text-body-lg [&_svg:not([class*='size-'])]:size-5",
        "icon-xs": "size-7 rounded-md [&_svg:not([class*='size-'])]:size-3.5",
        "icon-sm": "size-8 rounded-md",
        icon: "size-9",
        "icon-lg": "size-11 rounded-xl",
      },
      shape: {
        default: "",
        pill: "rounded-full",
      },
      block: {
        true: "w-full",
        false: "",
      },
    },
    defaultVariants: {
      variant: "primary",
      size: "md",
      shape: "default",
      block: false,
    },
  },
);

type ButtonProps = ButtonPrimitive.Props &
  VariantProps<typeof buttonVariants> & {
    loading?: boolean;
  };

function Button({ className, variant, size, shape, block, loading = false, disabled, children, ...props }: ButtonProps) {
  const glass = variant === "glass";
  return (
    <ButtonPrimitive
      data-slot="button"
      data-variant={variant ?? "primary"}
      data-material={glass ? "liquid-regular" : undefined}
      data-refraction={glass ? "auto" : undefined}
      aria-busy={loading || undefined}
      disabled={disabled || loading}
      focusableWhenDisabled={loading}
      className={cn(buttonVariants({ variant, size, shape, block }), glass && "border-solid", className)}
      {...props}
    >
      {loading && <Spinner className="absolute" />}
      <span className={cn("inline-flex items-center gap-2", loading && "invisible")}>{children}</span>
    </ButtonPrimitive>
  );
}

export { Button, buttonVariants };
export type { ButtonProps };
