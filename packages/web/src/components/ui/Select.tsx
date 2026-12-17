import type { ComponentPropsWithRef } from "react";

export function Select({
  className = "",
  ...props
}: ComponentPropsWithRef<"select">) {
  return (
    <select
      className={`min-h-10 w-full rounded-md border border-control bg-background px-3 py-2 text-sm text-foreground disabled:cursor-not-allowed disabled:opacity-50 ${className}`}
      {...props}
    />
  );
}
