import { expect, test } from "bun:test";
import { generateId, type UpdateAnimeRequest } from "@anime-site/common";
import { Hono } from "hono";
import { mediaFileTable } from "@/features/media/model/mediaFileTable";
import { Config } from "@/shared/Config";
import { DB, type DrizzleDb } from "@/shared/Db";
import { getIntegrationTestContext } from "@/test/utils/integrationTestContext";
import { CatalogApi } from "./CatalogApi";
import { CatalogService } from "./CatalogService";

test("only the uploader can edit series details and leave an existing banner in place", async () => {
  const ctx = await getIntegrationTestContext();
  try {
    const catalog = ctx.container.get(CatalogService);
    const db = ctx.container.get(DB) as DrizzleDb;
    const anime = await catalog.createAnime({ title: "Test series" });
    expect(anime.description).toBeNull();
    expect(anime.bannerImageUrl).toBeNull();

    const bannerId = generateId();
    const bannerUrl = `/api/media/${bannerId}`;
    await db.insert(mediaFileTable).values({
      id: bannerId,
      kind: "cover",
      storageKey: `${bannerId}.png`,
      originalName: "banner.png",
      contentType: "image/png",
      sizeBytes: 10,
    });

    const api = new CatalogApi(
      catalog,
      new Config({ uploaderOidcSubject: "uploader" }),
    );
    const app = new Hono();
    app.use("*", async (c, next) => {
      c.set("oidcIdentity", {
        issuer: "test",
        subject: c.req.header("x-test-subject") ?? "viewer",
        displayName: "Test member",
      });
      await next();
    });
    app.route("/", api.build());

    const update = (subject: string, body: UpdateAnimeRequest) =>
      app.request(`/anime/${anime.id}`, {
        method: "PATCH",
        headers: {
          "content-type": "application/json",
          "x-test-subject": subject,
        },
        body: JSON.stringify(body),
      });

    const forbidden = await update("viewer", { description: "Not allowed" });
    expect(forbidden.status).toBe(403);
    expect(
      (await catalog.getCatalog()).find(({ id }) => id === anime.id),
    ).toMatchObject({ description: null });

    const saved = await update("uploader", {
      description: "  A new description  ",
      bannerMediaId: bannerId,
    });
    expect(saved.status).toBe(200);
    expect(await saved.json()).toMatchObject({
      description: "A new description",
      bannerImageUrl: bannerUrl,
    });

    const edited = await update("uploader", { description: "Edited" });
    expect(edited.status).toBe(200);
    expect(
      (await catalog.getCatalog()).find(({ id }) => id === anime.id),
    ).toMatchObject({ description: "Edited", bannerImageUrl: bannerUrl });

    const removed = await update("uploader", {
      description: null,
      bannerMediaId: null,
    });
    expect(removed.status).toBe(200);
    expect(await removed.json()).toMatchObject({
      description: null,
      bannerImageUrl: null,
    });
  } finally {
    await ctx.dispose();
  }
});