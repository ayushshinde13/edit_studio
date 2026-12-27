"use client";

import * as React from "react";
import * as SliderPrimitive from "@radix-ui/react-slider";
import { cn } from "@/lib/utils";

const Slider = React.forwardRef<
  React.ElementRef<typeof SliderPrimitive.Root>,
  React.ComponentPropsWithoutRef<typeof SliderPrimitive.Root>
>(({ className, ...props }, ref) => (
  <SliderPrimitive.Root
    ref={ref}
    className={cn(
      "relative flex w-full touch-none select-none items-center cursor-pointer h-7 sm:h-6",
      className
    )}
    {...props}
  >
    <SliderPrimitive.Track className="relative h-2 sm:h-1.5 w-full grow overflow-hidden rounded-full bg-[#e5e7eb] dark:bg-[var(--border)]">
      <SliderPrimitive.Range className="absolute h-full bg-[#fb6b6a] dark:bg-[var(--accent-btn)]" />
    </SliderPrimitive.Track>
    <SliderPrimitive.Thumb className="block h-5 w-5 sm:h-4 sm:w-4 rounded-full border-2 border-[#fb6b6a] dark:border-[var(--accent-btn)] bg-white dark:bg-[var(--bg-card)] shadow-sm transition-transform active:scale-110 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#fb6b6a] dark:focus-visible:ring-[var(--ring)] disabled:pointer-events-none disabled:opacity-40" />
  </SliderPrimitive.Root>
));
Slider.displayName = SliderPrimitive.Root.displayName;

export { Slider };

