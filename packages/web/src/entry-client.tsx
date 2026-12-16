import { RouterClient } from "@tanstack/react-router/ssr/client";
import { StrictMode, Suspense } from "react";
import { hydrateRoot } from "react-dom/client";
import { makeRouter } from "./router";

hydrateRoot(
  document.getElementById("root")!,
  <StrictMode>
    <Suspense>
      <RouterClient router={makeRouter()} />
    </Suspense>
  </StrictMode>,
);