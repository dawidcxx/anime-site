import { expect, test } from "bun:test";
import {
  generateId,
  type UpdateAnimeRequest,
  type UpdateEpisodeRequest,
} from "@anime-site/common";
import { Hono } from "hono";
import { mediaFileTable } from "@/features/media/model/mediaFileTable";
import { Config } from "@/shared/Config";
import { DB, type DrizzleDb } from "@/shared/Db";
import { getIntegrationTestContext } from "@/test/utils/integrationTestContext";
import { CatalogApi } from "./CatalogApi";
import { CatalogService } from "./CatalogService";
import { VideoEncodeService } from "./VideoEncodeService";

test("only the uploader can edit series details and episode properties", async () => {
  const ctx = await getIntegrationTestContext();
  try {
    const catalog = ctx.container.get(CatalogService);
    const db = ctx.container.get(DB) as DrizzleDb;
    const anime = await catalog.createAnime({ title: "Test series" });
    expect(anime.language).toBe("JPY");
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
      ctx.container.get(VideoEncodeService),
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
      title: " Updated series ",
      description: "  A new description  ",
      language: "eng",
      bannerMediaId: bannerId,
    });
    expect(saved.status).toBe(200);
    expect(await saved.json()).toMatchObject({
      title: "Updated series",
      description: "A new description",
      language: "eng",
      bannerImageUrl: bannerUrl,
    });

    const edited = await update("uploader", { description: "Edited" });
    expect(edited.status).toBe(200);
    expect(
      (await catalog.getCatalog()).find(({ id }) => id === anime.id),
    ).toMatchObject({
      title: "Updated series",
      description: "Edited",
      language: "eng",
      bannerImageUrl: bannerUrl,
    });

    const removed = await update("uploader", {
      description: null,
      bannerMediaId: null,
    });
    expect(removed.status).toBe(200);
    expect(await removed.json()).toMatchObject({
      description: null,
      bannerImageUrl: null,
    });

    const videoMediaId = generateId();
    await db.insert(mediaFileTable).values({
      id: videoMediaId,
      kind: "video",
      storageKey: `${videoMediaId}.mp4`,
      originalName: "episode.mp4",
      contentType: "video/mp4",
      sizeBytes: 10,
    });
    const season = await catalog.createSeason({
      animeId: anime.id,
      seasonNumber: 1,
      displayTitle: null,
      description: "Test season",
      coverMediaId: bannerId,
    });
    const episode = await catalog.createEpisode({
      seasonId: season.id,
      episodeNumber: 1,
      title: null,
      videoMediaId,
    });
    expect(episode.audioLanguage).toBeNull();

    const updateEpisode = (subject: string, body: UpdateEpisodeRequest) =>
      app.request(`/episodes/${episode.id}`, {
        method: "PATCH",
        headers: {
          "content-type": "application/json",
          "x-test-subject": subject,
        },
        body: JSON.stringify(body),
      });

    const properties = {
      title: " A dubbed episode ",
      audioLanguage: "JPY",
    } as const;
    expect((await updateEpisode("viewer", properties)).status).toBe(403);
    expect(
      (await catalog.getEpisode({ episodeId: episode.id })).episode
        .audioLanguage,
    ).toBeNull();
    expect(
      await (
        await app.request("/admin/episode-videos", {
          headers: { "x-test-subject": "uploader" },
        })
      ).json(),
    ).toMatchObject({
      videos: [{ episodeId: episode.id, audioLanguage: "eng", sizeBytes: 10 }],
    });
    expect((await app.request("/admin/episode-videos")).status).toBe(403);
    expect((await updateEpisode("uploader", properties)).status).toBe(200);
    expect(
      (await catalog.getEpisode({ episodeId: episode.id })).episode,
    ).toMatchObject({
      title: "A dubbed episode",
      audioLanguage: "JPY",
    });
    expect(
      (await updateEpisode("uploader", { title: null, audioLanguage: null }))
        .status,
    ).toBe(200);
    expect(
      (await catalog.getEpisode({ episodeId: episode.id })).episode
        .audioLanguage,
    ).toBeNull();
  } finally {
    await ctx.dispose();
  }
});
