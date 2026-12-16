import type { ComponentPropsWithRef } from "react";

const fieldClass =
  "block w-full rounded-md border border-control bg-background px-3 py-2 text-sm text-foreground placeholder:text-muted disabled:cursor-not-allowed disabled:opacity-50 aria-invalid:border-danger";

export function Input({
  className = "",
  ...props
}: ComponentPropsWithRef<"input">) {
  const fileClass =
    props.type === "file"
      ? "min-w-0 file:mr-3 file:cursor-pointer file:rounded file:bg-raised file:px-2 file:py-1 file:font-medium file:text-foreground"
      : "";
  return (
    <input
      className={`min-h-10 ${fieldClass} ${fileClass} ${className}`}
      {...props}
    />
  );
}

export function Textarea({
  className = "",
  ...props
}: ComponentPropsWithRef<"textarea">) {
  return (
    <textarea
      className={`min-h-24 resize-y ${fieldClass} ${className}`}
      {...props}
    />
  );
}

export function Checkbox({
  className = "",
  ...props
}: Omit<ComponentPropsWithRef<"input">, "type">) {
  return (
    <input
      {...props}
      type="checkbox"
      className={`size-4 shrink-0 cursor-pointer accent-primary disabled:cursor-not-allowed disabled:opacity-50 ${className}`}
    />
  );
}