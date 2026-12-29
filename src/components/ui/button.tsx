import { cva, type VariantProps } from "class-variance-authority";
import { Slot } from "radix-ui";
import { cn } from "@/lib/utils";

const buttonVariants = cva(
  "inline-flex items-center justify-center gap-2 rounded-md font-medium whitespace-nowrap transition-colors disabled:opacity-50 [&_svg]:size-4 [&_svg]:shrink-0",
  {
    variants: {
      variant: {
        default: "bg-ink text-white hover:bg-ink-soft",
        accent: "bg-rose text-white hover:bg-rose-dark",
        outline: "border border-line bg-surface hover:bg-paper",
        ghost: "hover:bg-ink/5",
        danger: "border border-rose/40 bg-surface text-rose-dark hover:bg-rose/5",
      },
      size: { default: "h-11 px-5", sm: "h-9 px-3.5 text-sm", lg: "h-13 px-7 text-lg" },
    },
    defaultVariants: { variant: "default", size: "default" },
  },
);

export function Button({
  className,
  variant,
  size,
  asChild,
  ...props
}: React.ComponentProps<"button"> & VariantProps<typeof buttonVariants> & { asChild?: boolean }) {
  const Comp = asChild ? Slot.Root : "button";
  return <Comp className={cn(buttonVariants({ variant, size }), className)} {...props} />;
}
