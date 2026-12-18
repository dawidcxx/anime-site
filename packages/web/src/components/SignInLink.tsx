import { signInPath } from "@anime-site/common";
import { useLocation } from "@tanstack/react-router";

export function SignInLink({
  className,
  children = "Sign in",
}: {
  className?: string;
  children?: string;
}) {
  const returnTo = useLocation({ select: (location) => location.href });
  return (
    <a
      className={className}
      href={`${signInPath}?${new URLSearchParams({ returnTo })}`}
    >
      {children}
    </a>
  );
}
