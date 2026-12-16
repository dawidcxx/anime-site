import type { ComponentPropsWithRef } from "react";

const variants = {
  primary:
    "button-beveled border-transparent bg-primary text-on-primary hover:enabled:bg-primary/85",
  secondary:
    "button-beveled border-line bg-raised text-foreground hover:enabled:bg-raised/60",
  outline:
    "button-beveled border-control text-foreground hover:enabled:bg-raised",
  ghost:
    "border-transparent text-muted transition-colors hover:enabled:bg-raised hover:enabled:text-foreground active:enabled:bg-raised",
  danger:
    "button-beveled border-danger/40 bg-danger/10 text-danger hover:enabled:bg-danger/20",
};

const sizes = {
  sm: "min-h-8 px-3 text-xs",
  md: "min-h-10 px-4 text-sm",
};

type ButtonProps = ComponentPropsWithRef<"button"> & {
  variant?: keyof typeof variants;
  size?: keyof typeof sizes;
};

export function Button({
  variant = "primary",
  size = "md",
  className = "",
  type = "button",
  ...props
}: ButtonProps) {
  return (
    <button
      type={type}
      className={`inline-flex cursor-pointer items-center justify-center gap-2 rounded-md border py-1.5 font-semibold disabled:cursor-not-allowed disabled:opacity-50 ${variants[variant]} ${sizes[size]} ${className}`}
      {...props}
    />
  );
}
