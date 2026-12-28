import { afterEach, describe, expect, spyOn, test } from "bun:test";
import * as client from "./client";
import { refreshHomeFeed, fetchMoodPlaylistOrBrowse } from "./api";
afterEach(() => {
  spies.splice(0).forEach((s) => s.mockRestore());
});
const spies: ReturnType<typeof spyOn>[] = [];
describe("ytmusic api edge cases", () => {
  test("fetchHomeFeed handles missing filters without throwing", async () => {
    const fakeFeed = {
      filters: undefined,
      sections: [],
      applyFilter: async () => fakeFeed,
    };
    spies.push(
      spyOn(client, "getInnertube").mockResolvedValue({
        music: { getHomeFeed: async () => fakeFeed },
      } as unknown as Awaited<ReturnType<typeof client.getInnertube>>),
    );
    const result = await refreshHomeFeed("Energize");
    expect(result).toEqual({ sections: [], filters: [] });
  });
  test("fetchMoodPlaylistOrBrowse matches provided title instead of Chill and skips redirect when empty", async () => {
    const calls: Record<string, unknown>[] = [];
    spies.push(
      spyOn(client, "getInnertube").mockResolvedValue({
        actions: {
          execute: async (_path: string, payload: Record<string, unknown>) => {
            calls.push(payload);
            return { data: payload };
          },
        },
      } as unknown as Awaited<ReturnType<typeof client.getInnertube>>),
    );
    spies.push(
      spyOn(client, "getParser").mockResolvedValue({
        parseResponse: (data: Record<string, unknown>) =>
          data.browseId === "FEmusic_moods_and_genres"
            ? {
                contents: [
                  {
                    contents: [
                      {
                        button_text: "Chill",
                        endpoint: {
                          payload: { browseId: "VLchill", params: "p1" },
                        },
                      },
                      {
                        button_text: "Party",
                        endpoint: {
                          payload: { browseId: "VLparty", params: "p2" },
                        },
                      },
                    ],
                  },
                ],
              }
            : { header: { title: "Party" }, contents: [] },
      } as unknown as Awaited<ReturnType<typeof client.getParser>>),
    );
    await fetchMoodPlaylistOrBrowse(
      "FEmusic_moods_and_genres_category",
      undefined,
      "Party",
    );
    expect(calls[0]?.browseId).toBe("FEmusic_moods_and_genres");
    expect(calls[1]).toMatchObject({ browseId: "VLparty", params: "p2" });
    calls.length = 0;
    await fetchMoodPlaylistOrBrowse("FEmusic_moods_and_genres_category");
    expect(calls).toHaveLength(1);
    expect(calls[0]?.browseId).toBe("FEmusic_moods_and_genres_category");
  });
});
