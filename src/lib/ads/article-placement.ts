import type { BlogBlock } from "../blog/types";

function words(block: BlogBlock): number {
  const text = block.type === "paragraph" || block.type === "quote" ? block.text
    : block.type === "list" ? block.items.join(" ")
    : block.type === "table" ? [...block.headers, ...block.rows.flat()].join(" ") : "";
  return text.trim() ? text.trim().split(/\s+/).length : 0;
}

// Only a complete H2 section boundary; never split a content block or HTML.
export function articleAdIndex(blocks: readonly BlogBlock[]): number | null {
  const counts = blocks.map(words);
  const total = counts.reduce((sum, count) => sum + count, 0);
  if (total < 600) return null;
  let before = 0;
  let sectionSeen = false;
  for (let index = 0; index < blocks.length; index++) {
    const block = blocks[index];
    if (block.type === "heading" && block.level === 2) {
      if (sectionSeen && before >= 300 && total - before >= 200) return index;
      sectionSeen = true;
    }
    before += counts[index];
  }
  return null;
}
