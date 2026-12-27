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
          "flex h-8 w-full rounded-[6px] border border-[#e5e7eb] dark:border-[var(--border)] bg-white dark:bg-[var(--bg-card)] px-2.5 py-1 text-xs text-[#111827] dark:text-[var(--text-primary)] placeholder:text-[#6b7280] dark:placeholder:text-[#71717A] focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#fb6b6a] dark:focus-visible:ring-[var(--ring)] focus-visible:border-[#fb6b6a] dark:focus-visible:border-[var(--accent-btn)] disabled:cursor-not-allowed disabled:opacity-40 transition-colors",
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

