import { dirname, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { HttpStatusCodes, invariant, pickViteConfig } from "@anime-site/common";
import { serve } from "@hono/node-server";
import { inject, injectable } from "@needle-di/core";
import { Hono } from "hono";
import { bodyLimit } from "hono/body-limit";
import { cors } from "hono/cors";
import { secureHeaders } from "hono/secure-headers";
import { mountAuth } from "@/features/auth/AuthApi";
import { TodosApi } from "@/features/todos/TodosApi";
import { honoJsErrorHandler } from "@/lib/honoJsApiErrorHandler";
import { Logger } from "@/lib/Logger";
import { requestObservability } from "@/lib/requestObservability";
import { type RenderPage, serveStaticAssets } from "@/lib/serveStaticAssets";
import { Config } from "./Config";
import { readOidcConfig } from "./OidcConfig";
import type { OnDeinit } from "./OnDeinit";
import type { OnInit } from "./OnInit";

@injectable()
export class HttpServer implements OnDeinit, OnInit {
  private serverRef: ReturnType<typeof serve> | null = null;

  constructor(
    private readonly config = inject(Config),
    private readonly todosApi = inject(TodosApi),
  ) {}

  async init() {
    invariant(this.serverRef === null, "Must not call .init() twice");
    const app = this.buildRoutes();

    this.serverRef = serve({
      fetch: app.fetch,
      port: parseInt(this.config.httpPort),
      hostname: this.config.httpHost,
    });

    logger.info(
      `Server running at http://${this.config.httpHost}:${this.config.httpPort}`,
      {
        port: this.config.httpPort,
      },
    );
  }

  async deinit() {
    logger.info("Closing HTTP service");
    if (this.serverRef) {
      await new Promise<void>((res) => this.serverRef!.close(() => res()));
      this.serverRef = null;
    }
  }

  private buildRoutes() {
    const app = new Hono();
    const api = new Hono();

    app.use("*", requestObservability());
    app.use("*", secureHeaders());
    const oidc = readOidcConfig(process.env);
    if (oidc) mountAuth(app, oidc);
    applySecurityMiddlewares(app, this.config);

    const distPath = dirname(fileURLToPath(import.meta.url));
    const frontendDistPath = resolve(distPath, "public");
    const rendererUrl = pathToFileURL(resolve(distPath, "ssr/entry-server.js"));
    const fallBackErrorHandlerLogger = Logger.for("api.onError");
    api.onError(honoJsErrorHandler(fallBackErrorHandlerLogger));

    api.route("/", this.todosApi.build());
    app.route("/api", api);
    app.get(
      "*",
      serveStaticAssets(
        frontendDistPath,
        pickViteConfig(process.env),
        async (request, template) => {
          const { renderPage }: { renderPage: RenderPage } = await import(
            rendererUrl.href
          );
          return renderPage(request, template);
        },
      ),
    );

    logger.info("Registered API routes", {
      routes: app.routes.map((it) => [it.method, it.path]),
    });

    return app;
  }
}

const logger = Logger.for(HttpServer);

function applySecurityMiddlewares(app: Hono, config: Config) {
  if (config.corsOrigins.length > 0) {
    app.use(
      "*",
      cors({
        origin: config.corsOrigins,
        credentials: true,
        allowMethods: [
          "GET",
          "HEAD",
          "POST",
          "PATCH",
          "PUT",
          "DELETE",
          "OPTIONS",
        ],
        allowHeaders: ["Content-Type", "Authorization", "X-Request-Id"],
        maxAge: 600,
      }),
    );
  }

  app.use(
    "*",
    bodyLimit({
      maxSize: config.maxRequestBodyBytes,
      onError: (c) =>
        c.json(
          {
            code: "PayloadTooLarge",
            message: "Request body exceeds the configured limit",
          },
          HttpStatusCodes.PAYLOAD_TOO_LARGE,
        ),
    }),
  );
}
