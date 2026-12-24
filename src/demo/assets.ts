// The demo's stand-in for <app_data>: the bundled sample images, plus whatever
// is dropped on the canvas while the page is open.

const bundled = import.meta.glob<string>("./images/*.webp", {
  eager: true,
  query: "?url",
  import: "default",
});

const added = new Map<string, string>();

/** "images/cat.webp" → a URL the browser can load. */
export function demoAssetSrc(relPath: string): string {
  const src = added.get(relPath) ?? bundled[`./${relPath}`];
  if (!src) throw new Error(`no demo asset at ${relPath}`);
  return src;
}

/** Keep a dropped or pasted image until the page reloads. */
export function saveDemoAsset(file: Blob, ext: string): string {
  const relPath = `images/${crypto.randomUUID()}.${ext}`;
  added.set(relPath, URL.createObjectURL(file));
  return relPath;
}
