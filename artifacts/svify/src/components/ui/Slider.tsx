import React, { forwardRef, InputHTMLAttributes } from 'react';
import { cn } from '@/lib/utils';

export interface SliderProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'type'> {
  value: number;
  max?: number;
  min?: number;
  onValueChange: (value: number) => void;
}

export const Slider = forwardRef<HTMLInputElement, SliderProps>(
  ({ className, value, max = 100, min = 0, onValueChange, ...props }, ref) => {
    const percentage = max === min ? 0 : ((value - min) / (max - min)) * 100;

    return (
      <div className={cn("relative group flex items-center w-full h-3", className)}>
        {/* Unfilled track */}
        <div className="absolute left-0 right-0 h-1 bg-white/20 rounded-full pointer-events-none" />
        {/* Filled track — always primary, grows to current value */}
        <div
          className="absolute left-0 h-1 bg-primary rounded-full pointer-events-none"
          style={{ width: `${percentage}%` }}
        />
        <input
          ref={ref}
          type="range"
          min={min}
          max={max}
          value={value}
          onChange={(e) => onValueChange(Number(e.target.value))}
          className="svify-slider relative z-10 w-full"
          {...props}
        />
      </div>
    );
  }
);
Slider.displayName = 'Slider';
