type LabelImage = Pick<HTMLImageElement, "src" | "onload" | "onerror" | "decode" | "complete" | "naturalWidth">;

// One deadline for the whole snapshot, including decode; no canvas or CORS needed.
export const preparePriceLabelImages = (
  urls: (string | null | undefined)[],
  { timeoutMs = 8000, createImage = () => new Image(), signal }: {
    timeoutMs?: number;
    createImage?: () => LabelImage;
    signal?: AbortSignal;
  } = {},
): Promise<string[]> => new Promise((resolve) => {
  const unique = [...new Set(urls.filter((url): url is string => Boolean(url?.trim())))];
  if (!unique.length || signal?.aborted) { resolve(unique); return; }
  const failed = new Set(unique);
  const images: LabelImage[] = [];
  let remaining = unique.length;
  let finished = false;
  const finish = () => {
    if (finished) return;
    finished = true;
    clearTimeout(timer);
    signal?.removeEventListener("abort", finish);
    for (const image of images) { image.onload = null; image.onerror = null; }
    resolve([...failed]);
  };
  const timer = setTimeout(finish, timeoutMs);
  signal?.addEventListener("abort", finish, { once: true });
  for (const url of unique) {
    if (finished) break;
    let settled = false;
    const settle = (ok: boolean) => {
      if (finished || settled) return;
      settled = true;
      if (ok) failed.delete(url);
      if (--remaining === 0) finish();
    };
    try {
      const image = createImage();
      images.push(image);
      image.onerror = () => settle(false);
      const loaded = () => {
        void image.decode().then(() => settle(image.naturalWidth > 0), () => settle(false));
      };
      image.onload = loaded;
      image.src = url;
      if (image.complete) {
        if (image.naturalWidth > 0) loaded();
        else settle(false);
      }
    } catch { settle(false); }
  }
});
