import * as React from "react";
import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";
const buttonVariants = cva(
  "inline-flex items-center justify-center whitespace-nowrap rounded-md font-medium transition-colors shrink-0 gap-2 disabled:pointer-events-none disabled:opacity-40 [&_svg]:shrink-0 [&_svg]:size-4",
  {
    variants: {
      variant: {
        default: "bg-primary text-[#08211b] hover:bg-[#8af1cb]",
        outline: "border border-line bg-raised hover:bg-muted",
        ghost: "text-dim hover:bg-muted hover:text-white",
        destructive: "bg-red-400/12 text-red-300 hover:bg-red-400/25",
      },
      size: {
        default: "px-3.5 h-9 text-[13px]",
        sm: "px-2.5 h-8 text-xs",
        icon: "size-8",
      },
    },
    defaultVariants: { variant: "default", size: "default" },
  },
);
export function Button({
  className,
  variant,
  size,
  asChild = false,
  ...props
}: React.ComponentProps<"button"> &
  VariantProps<typeof buttonVariants> & { asChild?: boolean }) {
  const Comp = asChild ? Slot : "button";
  return (
    <Comp
      data-slot="button"
      className={cn(buttonVariants({ variant, size, className }))}
      {...props}
    />
  );
}
