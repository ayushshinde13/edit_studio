import * as React from "react";
import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const buttonVariants = cva(
  "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-lg text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF5B63] disabled:pointer-events-none disabled:opacity-50 select-none",
  {
    variants: {
      variant: {
        default:
          "bg-[#FF5B63] text-white shadow hover:bg-[#FF737A] active:scale-[0.98]",
        destructive:
          "bg-[#741522] text-[#F5F5F5] border border-[#FF5B63]/40 shadow-sm hover:bg-[#991b1b] active:scale-[0.98]",
        outline:
          "border border-[#29292E] bg-[#18181B] hover:bg-[#4A1018] hover:border-[#741522] hover:text-[#F5F5F5] text-[#F5F5F5]",
        secondary:
          "bg-[#18181B] text-[#F5F5F5] border border-[#29292E] shadow-sm hover:bg-[#4A1018] hover:border-[#741522] active:scale-[0.98]",
        ghost:
          "hover:bg-[#18181B] hover:text-[#F5F5F5] text-[#A1A1AA]",
        link:
          "text-[#FF5B63] hover:text-[#FF737A] underline-offset-4 hover:underline",
      },
      size: {
        default: "h-10 px-4 py-2",
        sm: "h-8 rounded-md px-3 text-xs",
        lg: "h-12 rounded-xl px-8 text-base font-semibold",
        icon: "h-10 w-10",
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

