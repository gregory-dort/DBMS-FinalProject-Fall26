/** A whole-number input with − / + buttons, kept between min and max. */
import { cn } from "@/lib/utils";
import { Button } from "./button";

export function QuantityStepper({
  value,
  onChange,
  min = 1,
  max,
  disabled,
  invalid,
  id,
}: {
  value: string;
  onChange: (value: string) => void;
  min?: number;
  max?: number;
  disabled?: boolean;
  invalid?: boolean;
  id?: string;
}) {
  const n = Number(value);
  const current = Number.isFinite(n) ? Math.trunc(n) : min;
  const clamp = (v: number) => Math.max(min, max === undefined ? v : Math.min(max, v));

  return (
    <div className="flex items-center gap-2">
      <Button
        type="button"
        variant="outline"
        size="icon"
        aria-label="Decrease quantity"
        disabled={disabled || current <= min}
        onClick={() => onChange(String(clamp(current - 1)))}
      >
        −
      </Button>
      <input
        id={id}
        type="number"
        inputMode="numeric"
        min={min}
        max={max}
        step={1}
        required
        disabled={disabled}
        aria-invalid={invalid || undefined}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onBlur={() => value !== "" && onChange(String(clamp(current)))}
        className={cn(
          "h-9 w-20 rounded-md border border-input bg-white px-2 text-center text-sm tabular-nums shadow-xs outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:opacity-50",
          "[appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none",
          invalid && "border-red-400 focus-visible:ring-red-200",
        )}
      />
      <Button
        type="button"
        variant="outline"
        size="icon"
        aria-label="Increase quantity"
        disabled={disabled || (max !== undefined && current >= max)}
        onClick={() => onChange(String(clamp(current + 1)))}
      >
        +
      </Button>
    </div>
  );
}
