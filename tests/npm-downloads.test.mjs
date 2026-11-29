import assert from "node:assert/strict";
import { test } from "node:test";
import { getNpmDownloadStats } from "../scripts/npm-downloads.mjs";

test("aggregates all daily npm downloads through the previous UTC day", async () => {
  const requests = [];
  const fetchImpl = async (url) => {
    requests.push(String(url));
    if (requests.length === 1) {
      return {
        ok: true,
        json: async () => ({ time: { created: "2024-03-03T15:53:09.270Z" } }),
      };
    }
    return {
      ok: true,
      json: async () => ({ "men-pack": { "2024-03-03": 158, "2024-03-04": 6 } }),
    };
  };

  const result = await getNpmDownloadStats(fetchImpl, new Date("2026-11-29T13:00:00.000Z"));

  assert.deepEqual(result, {
    package: "men-pack",
    downloads: 164,
    start: "2024-03-03",
    end: "2026-11-28",
  });
  assert.match(requests[1], /from=2024-03-03/);
  assert.match(requests[1], /until=2026-11-28/);
});

test("rejects malformed npm download history", async () => {
  const fetchImpl = async (url) => ({
    ok: true,
    json: async () =>
      String(url).includes("registry.npmjs.org")
        ? { time: { created: "2024-03-03T15:53:09.270Z" } }
        : { "men-pack": { "2024-03-03": -1 } },
  });

  await assert.rejects(
    getNpmDownloadStats(fetchImpl, new Date("2026-11-29T13:00:00.000Z")),
    /invalid daily download counts/,
  );
});
