import * as React from "react";
import { cn } from "@/lib/utils";

export interface InputProps
  extends React.InputHTMLAttributes<HTMLInputElement> {}

const Input = React.forwardRef<HTMLInputElement, InputProps>(
  ({ className, type, ...props }, ref) => {
    return (
      <input
        type={type}
        className={cn(
          "flex h-10 w-full rounded-lg border border-[#29292E] bg-[#0D0D0F] px-3 py-2 text-sm text-[#F5F5F5] placeholder:text-[#A1A1AA]/70 focus-visible:outline-none focus-visible:border-[#741522] focus-visible:ring-2 focus-visible:ring-[#FF5B63] disabled:cursor-not-allowed disabled:opacity-50",
          className
        )}
        ref={ref}
        {...props}
      />
    );
  }
);
Input.displayName = "Input";

export { Input };

