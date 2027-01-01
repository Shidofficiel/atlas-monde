import { describe, expect, it } from "vitest";
import { buildTopology } from "./build.ts";

describe("buildTopology", () => {
  it("refuses an archive whose hash is not the pinned one", async () => {
    await expect(
      buildTopology(Buffer.from("not the real archive")),
    ).rejects.toThrow(/NE_SHA256/);
  });
});
