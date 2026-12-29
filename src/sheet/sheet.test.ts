// @ts-expect-error node types aren't installed
import { createHash } from "node:crypto";
// @ts-expect-error node types aren't installed
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { PRESETS } from "../lib/themes";

const read = (file: string): string => readFileSync(`src/sheet/${file}`, "utf8");

describe("the shared styles", () => {
  it.each(["tokens.css", "parts.css"])("%s is an unedited copy from arbxz/shadowscript-theme", (file) => {
    const css = read(file);
    const cut = css.indexOf("\n");
    const hash = createHash("sha256").update(css.slice(cut + 1)).digest("hex");
    expect(css.slice(0, cut)).toContain(`sha256:${hash}`);
  });

  // The app doesn't load tokens.css, because its colours come from the presets.
  // Drafting is that same paper, so the two have to agree.
  it("the Drafting preset is the shared paper", () => {
    const paper = read("tokens.css");
    const token = (name: string) => paper.match(new RegExp(`--${name}: ([^;]+);`))?.[1];
    const { bg, surfaceSolid, border, lineStrong, text, textDim, danger } = PRESETS.Drafting;
    expect({ bg, surfaceSolid, border, lineStrong, text, textDim, danger }).toEqual({
      bg: token("bg"),
      surfaceSolid: token("raised"),
      border: token("line"),
      lineStrong: token("line-strong"),
      text: token("text"),
      textDim: token("text-2"),
      danger: token("danger"),
    });
  });
});
