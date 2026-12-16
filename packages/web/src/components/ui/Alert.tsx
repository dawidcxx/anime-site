import type { ComponentPropsWithRef } from "react";

const variants = {
  info: "border-primary/25 bg-primary/8 text-primary",
  success: "border-success/25 bg-success/8 text-success",
  warning: "border-warning/25 bg-warning/8 text-warning",
  danger: "border-danger/25 bg-danger/8 text-danger",
};

type AlertProps = ComponentPropsWithRef<"div"> & {
  variant?: keyof typeof variants;
};

export function Alert({
  variant = "info",
  className = "",
  ...props
}: AlertProps) {
  return (
    <div
      className={`rounded-lg border px-4 py-3 text-sm ${variants[variant]} ${className}`}
      {...props}
    />
  );
}