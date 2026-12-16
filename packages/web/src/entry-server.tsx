import { SSR_OUTLET } from "@anime-site/common";
import {
  createRequestHandler,
  renderSsrHtmlResponse,
  RouterServer,
} from "@tanstack/react-router/ssr/server";
import { Suspense } from "react";
import { renderToString } from "react-dom/server";
import { makeRouter } from "./router";

export function renderPage(
  request: Request,
  template: string,
): Promise<Response> {
  const handle = createRequestHandler({ request, createRouter: makeRouter });

  return handle(({ router, responseHeaders }) =>
    renderSsrHtmlResponse({
      router,
      responseHeaders,
      render: () =>
        template.replace(SSR_OUTLET, () =>
          renderToString(
            <Suspense>
              <RouterServer router={router} />
            </Suspense>,
          ),
        ),
    }),
  );
}