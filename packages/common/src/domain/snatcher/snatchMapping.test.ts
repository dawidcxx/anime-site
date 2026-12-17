import { expect, test } from "bun:test";
import {
  guessEpisodeNumber,
  snatcherReleaseIdFromUrl,
} from "./snatchMapping";

test("parses only Nyaa release view links", () => {
  expect(snatcherReleaseIdFromUrl("https://nyaa.si/view/781722")).toBe(781722);
  expect(snatcherReleaseIdFromUrl("https://www.nyaa.si/view/42/")).toBe(42);
  expect(snatcherReleaseIdFromUrl("https://example.com/view/42")).toBeNull();
  expect(snatcherReleaseIdFromUrl("https://nyaa.si/download/42.torrent")).toBeNull();
  expect(snatcherReleaseIdFromUrl("not a url")).toBeNull();
});

test("guesses episode numbers from common release filenames", () => {
  expect(
    guessEpisodeNumber("[SubsPlease] Show - 07 (1080p) [ABCD1234].mkv"),
  ).toBe(7);
  expect(guessEpisodeNumber("Show S02E12 [720p].mkv")).toBe(12);
  expect(guessEpisodeNumber("Show - Episode 03.mkv")).toBe(3);
  expect(guessEpisodeNumber("[Group] Show [1080p].mkv")).toBeNull();
});
