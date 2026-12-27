import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const badgeVariants = cva(
  "inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold transition-colors focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2",
  {
    variants: {
      variant: {
        default:
          "border-transparent bg-[#FF5B63] text-white shadow hover:bg-[#FF737A]",
        secondary:
          "border border-[#29292E] bg-[#18181B] text-[#F5F5F5] hover:bg-[#4A1018] hover:border-[#741522]",
        destructive:
          "border border-[#FF5B63]/40 bg-[#4A1018] text-[#FF5B63] shadow hover:bg-[#741522]",
        outline: "text-[#A1A1AA] border-[#29292E]",
        success: "border-transparent bg-emerald-500/10 text-emerald-400 border border-emerald-500/20",
        warning: "border-transparent bg-amber-500/10 text-amber-400 border border-amber-500/20",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  }
);

export interface BadgeProps
  extends React.HTMLAttributes<HTMLDivElement>,
    VariantProps<typeof badgeVariants> {}

function Badge({ className, variant, ...props }: BadgeProps) {
  return (
    <div className={cn(badgeVariants({ variant }), className)} {...props} />
  );
}

export { Badge, badgeVariants };

