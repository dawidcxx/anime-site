import type { ComponentPropsWithRef } from "react";

const variants = {
  primary: "border-transparent bg-primary text-on-primary hover:bg-primary/85",
  secondary: "border-line bg-raised text-foreground hover:bg-raised/60",
  outline: "border-control text-foreground hover:bg-raised",
  ghost: "border-transparent text-muted hover:bg-raised hover:text-foreground",
  danger: "border-danger/40 bg-danger/10 text-danger hover:bg-danger/20",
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
      className={`inline-flex cursor-pointer items-center justify-center gap-2 rounded-md border py-1.5 font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${variants[variant]} ${sizes[size]} ${className}`}
      {...props}
    />
  );
}