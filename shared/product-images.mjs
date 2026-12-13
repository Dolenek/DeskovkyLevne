// Xzone publishes the same photo at several widths. Keep the first URL
// (normally the full-size hero), preserving distinct photos and query strings.
const imageKey = (url) =>
  /^https:\/\/cdn\.xzone\.cz\/p\//i.test(url)
    ? url.replace(/-\d+w(?=\.(?:png|webp|jpe?g)(?:[?#]|$))/i, "")
    : url;

export const collectDistinctImages = (sources, sanitize) => {
  const images = new Map();
  for (const source of sources) {
    const url = sanitize(source)?.replace("/related/", "/big/");
    if (!url || /blank\.gif|\/150x150/i.test(url)) continue;
    const key = imageKey(url);
    if (!images.has(key)) images.set(key, url);
  }
  return [...images.values()];
};
