"use client";

import * as React from "react";
import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const buttonVariants = cva(
  "inline-flex items-center justify-center gap-1.5 whitespace-nowrap text-xs font-medium transition-colors select-none rounded-[6px] focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#fb6b6a] dark:focus-visible:ring-[var(--ring)] disabled:pointer-events-none disabled:opacity-40",
  {
    variants: {
      variant: {
        // Solid Accent Brand Button
        default:
          "bg-[#fb6b6a] text-white hover:bg-[#ea5857] active:bg-[#d94746] dark:bg-[var(--accent-btn)] dark:hover:bg-[var(--accent-hover)] dark:active:bg-[#e04850] border border-transparent shadow-none dark:shadow-[0_2px_10px_rgba(0,0,0,0.35)]",
        // Crisp 1px Outline Button
        outline:
          "border border-[#e5e7eb] dark:border-[var(--border)] bg-transparent dark:bg-[var(--bg-card)] text-[#111827] dark:text-[var(--text-primary)] hover:bg-[#f4f4f5] dark:hover:bg-[var(--bg-elevated)] hover:border-[#d1d5db] dark:hover:border-[var(--bg-maroon)]",
        // Flat Secondary Surface
        secondary:
          "bg-[#f4f4f5] dark:bg-[var(--bg-elevated)] text-[#111827] dark:text-[var(--text-primary)] border border-[#e5e7eb] dark:border-[var(--border)] hover:bg-[#e5e7eb] dark:hover:bg-[var(--bg-burgundy)]/60 dark:hover:border-[var(--bg-maroon)]",
        // Ghost Variant
        ghost:
          "text-[#6b7280] dark:text-[var(--text-muted)] hover:text-[#111827] dark:hover:text-[var(--text-primary)] hover:bg-[#f4f4f5] dark:hover:bg-[var(--bg-elevated)]",
        // Destructive Flat Red
        destructive:
          "bg-[#ef4444] text-white hover:bg-[#dc2626] border border-transparent",
        // Subtle Accent Flat
        subtle:
          "bg-[#fb6b6a]/10 text-[#fb6b6a] border border-[#fb6b6a]/20 hover:bg-[#fb6b6a]/20 dark:bg-[var(--bg-burgundy)]/75 dark:text-[var(--accent-hover)] dark:border-[var(--bg-maroon)] dark:hover:bg-[var(--bg-burgundy)]",
      },
      size: {
        default: "h-8 px-3 text-xs",
        sm: "h-7 px-2.5 text-[11px]",
        lg: "h-10 px-4 text-sm font-semibold",
        icon: "h-8 w-8 p-0",
        "icon-sm": "h-7 w-7 p-0",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  }
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  asChild?: boolean;
}

const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, asChild = false, ...props }, ref) => {
    const Comp = asChild ? Slot : "button";
    return (
      <Comp
        className={cn(buttonVariants({ variant, size, className }))}
        ref={ref}
        {...props}
      />
    );
  }
);
Button.displayName = "Button";

export { Button, buttonVariants };

