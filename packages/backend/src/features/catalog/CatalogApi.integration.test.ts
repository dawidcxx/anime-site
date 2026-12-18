import { expect, test } from "bun:test";
import {
  catalogContract,
  generateId,
  type UpdateAnimeRequest,
  type UpdateEpisodeRequest,
  type UpdateEpisodeVideoRequest,
} from "@anime-site/common";
import { eq } from "drizzle-orm";
import { Hono } from "hono";
import { parse } from "valibot";
import { mediaFileTable } from "@/features/media/model/mediaFileTable";
import { Config } from "@/shared/Config";
import { DB, type DrizzleDb } from "@/shared/Db";
import { getIntegrationTestContext } from "@/test/utils/integrationTestContext";
import { CatalogApi } from "./CatalogApi";
import { CatalogService } from "./CatalogService";
import { seasonTable } from "./model/seasonTable";
import { VideoEncodeService } from "./VideoEncodeService";

test("quick find ranks fuzzy season matches and tracks catalog changes", async () => {
  const ctx = await getIntegrationTestContext();
  try {
    const catalog = ctx.container.get(CatalogService);
    const db = ctx.container.get(DB) as DrizzleDb;
    const anime = await catalog.createAnime({ title: "Frieren" });
    const coverId = generateId();
    await db.insert(mediaFileTable).values({
      id: coverId,
      kind: "cover",
      storageKey: `${coverId}.png`,
      originalName: "cover.png",
      contentType: "image/png",
      sizeBytes: 10,
    });
    await catalog.updateAnime(anime.id, {
      description: null,
      bannerMediaId: coverId,
    });
    const first = await catalog.createSeason({
      animeId: anime.id,
      seasonNumber: 1,
      displayTitle: null,
      description: "Season one",
      coverMediaId: coverId,
    });
    const second = await catalog.createSeason({
      animeId: anime.id,
      seasonNumber: 2,
      displayTitle: "Northern Plateau",
      description: "Season two",
      coverMediaId: coverId,
    });

    const app = ctx.container.get(CatalogApi).build();
    async function search(q: string) {
      const response = await app.request(
        `/catalog/search?${new URLSearchParams({ q })}`,
      );
      expect(response.status).toBe(200);
      return parse(
        catalogContract.searchSeasons.response,
        await response.json(),
      ).results;
    }

    expect(await search(" friern ")).toMatchObject([
      { seasonId: first.id, animeTitle: "Frieren", seasonNumber: 1 },
      { seasonId: second.id, animeTitle: "Frieren", seasonNumber: 2 },
    ]);
    expect((await search("Frieren   season 2"))[0]).toMatchObject({
      seasonId: second.id,
      seasonTitle: "Northern Plateau",
      bannerImageUrl: `/api/media/${coverId}`,
      coverImageUrl: `/api/media/${coverId}`,
    });
    expect((await search("Northern Plat"))[0]).toMatchObject({
      seasonId: second.id,
    });
    expect(await search("zzzzqqqq")).toEqual([]);
    expect(await search("%%")).toEqual([]);

    await catalog.updateAnime(anime.id, {
      title: "Elven Journey",
      description: null,
      bannerMediaId: null,
    });
    await db
      .update(seasonTable)
      .set({ displayTitle: "Beyond the Capital" })
      .where(eq(seasonTable.id, second.id));
    expect(await search("Frieren")).toEqual([]);
    expect(await search("Northern Plateau")).toEqual([]);
    expect((await search("Elven Journey season 2"))[0]).toMatchObject({
      seasonId: second.id,
      seasonTitle: "Beyond the Capital",
      bannerImageUrl: null,
    });
    await db.delete(seasonTable).where(eq(seasonTable.id, second.id));
    expect(await search("Beyond the Capital")).toEqual([]);
  } finally {
    await ctx.dispose();
  }
});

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
      title: " The Apothecary Diaries ",
      description: "  A new description  ",
      language: "eng",
      bannerMediaId: bannerId,
    });
    expect(saved.status).toBe(200);
    expect(await saved.json()).toMatchObject({
      title: "The Apothecary Diaries",
      description: "A new description",
      language: "eng",
      bannerImageUrl: bannerUrl,
    });

    const edited = await update("uploader", { description: "Edited" });
    expect(edited.status).toBe(200);
    expect(
      (await catalog.getCatalog()).find(({ id }) => id === anime.id),
    ).toMatchObject({
      title: "The Apothecary Diaries",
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

    const adminUrl = `/admin/anime/${anime.id}`;
    const uploaderHeaders = { "x-test-subject": "uploader" };
    expect((await app.request(adminUrl)).status).toBe(403);
    expect(
      await (await app.request(adminUrl, { headers: uploaderHeaders })).json(),
    ).toMatchObject({ romajiTitle: null });
    const romajiTitle = "Kusuriya no Hitorigoto";
    expect(
      (await update("viewer", { description: null, romajiTitle })).status,
    ).toBe(403);
    const aliasUpdate = await update("uploader", {
      description: null,
      romajiTitle: ` ${romajiTitle} `,
    });
    expect(aliasUpdate.status).toBe(200);
    expect(await aliasUpdate.json()).toMatchObject({ romajiTitle });
    expect(
      await (await app.request(adminUrl, { headers: uploaderHeaders })).json(),
    ).toMatchObject({ romajiTitle, seasons: [{ id: season.id }] });

    const secondSeason = await catalog.createSeason({
      animeId: anime.id,
      seasonNumber: 2,
      displayTitle: null,
      description: "Test season two",
      coverMediaId: bannerId,
    });
    const searchAlias = (q: string) =>
      app.request(`/catalog/search?${new URLSearchParams({ q })}`);
    const aliasResults = await searchAlias("kusuriya no hitorigto");
    const searchBody = await aliasResults.text();
    const aliasMatches = parse(
      catalogContract.searchSeasons.response,
      JSON.parse(searchBody),
    );
    expect(aliasMatches.results[0]).toMatchObject({
      seasonId: season.id,
      animeTitle: "The Apothecary Diaries",
    });
    expect(searchBody).not.toContain(romajiTitle);
    const numberedMatches = parse(
      catalogContract.searchSeasons.response,
      await (await searchAlias(`${romajiTitle} season 2`)).json(),
    );
    expect(numberedMatches.results[0]).toMatchObject({
      seasonId: secondSeason.id,
    });

    await update("uploader", { description: "Other edits preserve the alias" });
    expect(
      await (await app.request(adminUrl, { headers: uploaderHeaders })).json(),
    ).toMatchObject({ romajiTitle });
    for (const publicUrl of ["/catalog", `/seasons/${season.id}`]) {
      const body = await (await app.request(publicUrl)).text();
      expect(body).not.toContain("romajiTitle");
      expect(body).not.toContain(romajiTitle);
    }

    const cleared = await update("uploader", {
      description: null,
      romajiTitle: null,
    });
    expect(await cleared.json()).toMatchObject({ romajiTitle: null });
    expect(await (await searchAlias(romajiTitle)).json()).toEqual({
      results: [],
    });
    expect(
      await (await searchAlias("The Apothecary Diaries")).json(),
    ).toMatchObject({
      results: [{ seasonId: season.id }, { seasonId: secondSeason.id }],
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
    expect((await app.request("/admin/encode-jobs")).status).toBe(403);
    const encodeJobs = await app.request("/admin/encode-jobs", {
      headers: { "x-test-subject": "uploader" },
    });
    expect(encodeJobs.status).toBe(200);
    expect(await encodeJobs.json()).toEqual({ jobs: [] });
    const cancelPath = `/admin/encode-jobs/${generateId()}`;
    expect(
      (await app.request(cancelPath, { method: "DELETE" })).status,
    ).toBe(403);
    expect(
      (
        await app.request(cancelPath, {
          method: "DELETE",
          headers: { "x-test-subject": "uploader" },
        })
      ).status,
    ).toBe(200);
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

    const [defaultVideo] = (await catalog.getEpisode({ episodeId: episode.id }))
      .videos;
    if (!defaultVideo) throw new Error("Missing default video");
    const secondMediaId = generateId();
    await db.insert(mediaFileTable).values({
      id: secondMediaId,
      kind: "video",
      storageKey: `${secondMediaId}.mp4`,
      originalName: "dub.mp4",
      contentType: "video/mp4",
      sizeBytes: 20,
    });
    const secondVideo = await catalog.addEpisodeVideo(episode.id, {
      mediaFileId: secondMediaId,
      audioLanguage: "JPY",
      label: null,
    });
    const editVideo = (
      subject: string,
      videoId: string,
      body: UpdateEpisodeVideoRequest,
    ) =>
      app.request(`/episodes/${episode.id}/videos/${videoId}`, {
        method: "PATCH",
        headers: {
          "content-type": "application/json",
          "x-test-subject": subject,
        },
        body: JSON.stringify(body),
      });

    expect(
      (await editVideo("viewer", secondVideo.id, { audioLanguage: "eng" }))
        .status,
    ).toBe(403);
    const corrected = await editVideo("uploader", secondVideo.id, {
      audioLanguage: "eng",
      label: " English dub ",
    });
    expect(corrected.status).toBe(200);
    expect(await corrected.json()).toMatchObject({
      audioLanguage: "eng",
      label: "English dub",
    });
    expect(
      (await catalog.getEpisode({ episodeId: episode.id })).episode
        .audioLanguage,
    ).toBeNull();

    expect(
      (await editVideo("uploader", defaultVideo.id, { label: "720p" })).status,
    ).toBe(200);
    expect(
      (await catalog.getEpisode({ episodeId: episode.id })).episode
        .audioLanguage,
    ).toBeNull();
    expect(
      (await editVideo("uploader", defaultVideo.id, { audioLanguage: "JPY" }))
        .status,
    ).toBe(200);
    const detail = await catalog.getEpisode({ episodeId: episode.id });
    expect(detail.episode.audioLanguage).toBe("JPY");
    expect(detail.videos).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          id: defaultVideo.id,
          audioLanguage: "JPY",
          label: "720p",
        }),
        expect.objectContaining({
          id: secondVideo.id,
          audioLanguage: "eng",
          label: "English dub",
        }),
      ]),
    );
    expect(await catalog.listEpisodeVideos()).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ id: secondVideo.id, filename: "dub.mp4" }),
      ]),
    );
  } finally {
    await ctx.dispose();
  }
});
