import type { ComponentPropsWithRef } from "react";

const variants = {
  primary:
    "button-beveled button-beveled-primary border-primary/70 bg-primary text-on-primary",
  secondary:
    "button-beveled border-control/80 bg-raised text-foreground",
  outline:
    "button-beveled border-control bg-surface text-foreground",
  ghost:
    "border-transparent text-muted transition-colors hover:enabled:bg-raised hover:enabled:text-foreground active:enabled:bg-raised",
  danger:
    "button-beveled button-beveled-danger border-danger/45 bg-danger/15 text-danger",
};

const sizes = {
  sm: "min-h-8 px-3 text-xs",
  md: "min-h-10 px-4 text-sm",
};

type ButtonProps = ComponentPropsWithRef<"button"> & {
  variant?: keyof typeof variants;
  size?: keyof typeof sizes;
};

export function buttonClasses(
  variant: keyof typeof variants = "primary",
  size: keyof typeof sizes = "md",
) {
  return `inline-flex cursor-pointer items-center justify-center gap-2 rounded-md border py-1.5 font-semibold disabled:cursor-not-allowed disabled:opacity-50 ${variants[variant]} ${sizes[size]}`;
}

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
      className={`${buttonClasses(variant, size)} ${className}`}
      {...props}
    />
  );
}
