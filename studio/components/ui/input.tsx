import { Input as InputPrimitive } from "@base-ui/react/input";
import { cn } from "@/lib/utils";

const inputClasses =
  "h-9 w-full min-w-0 rounded-lg border border-input bg-card px-3 text-body-sm text-foreground shadow-xs outline-none transition-[border-color,box-shadow] duration-150 placeholder:text-muted-foreground selection:bg-primary selection:text-primary-foreground file:mr-3 file:inline-flex file:h-7 file:border-0 file:bg-transparent file:text-footnote file:font-medium file:text-foreground hover:border-fenix-gray-8 focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/40 disabled:cursor-not-allowed disabled:opacity-[var(--fenix-opacity-disabled)] aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/20 data-invalid:border-destructive data-invalid:ring-3 data-invalid:ring-destructive/20";

const inputSizes = {
  sm: "h-8 px-2.5 text-footnote",
  md: "",
  lg: "h-11 rounded-xl px-4 text-body",
} as const;

const inputAppearances = {
  default: "",
  filled: "border-transparent bg-muted shadow-none hover:border-transparent hover:bg-fenix-gray-4 focus-visible:bg-card",
  glass: "border-[var(--m-rim)] bg-[var(--m-bg)] shadow-[inset_0_1px_3px_rgb(0_0_0/0.14)] placeholder:text-foreground/55 hover:border-[var(--m-rim)]",
} as const;

type InputProps = Omit<InputPrimitive.Props, "size"> & {
  size?: keyof typeof inputSizes;
  appearance?: keyof typeof inputAppearances;
};

function Input({ className, type, size = "md", appearance = "default", ...props }: InputProps) {
  return (
    <InputPrimitive
      data-slot="input"
      data-size={size}
      data-material={appearance === "glass" ? "frosted-thin" : undefined}
      type={type}
      className={cn(inputClasses, inputSizes[size], inputAppearances[appearance], className)}
      {...props}
    />
  );
}

export { Input, inputClasses };
export type { InputProps };
