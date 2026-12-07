import type { BlogBlock } from "../blog/types";

function words(block: BlogBlock): number {
  const text = block.type === "paragraph" || block.type === "quote" ? block.text
    : block.type === "list" ? block.items.join(" ")
    : block.type === "table" ? [...block.headers, ...block.rows.flat()].join(" ") : "";
  return text.trim() ? text.trim().split(/\s+/).length : 0;
}

export function isSubstantialArticle(blocks: readonly BlogBlock[]): boolean {
  return blocks.reduce((total, block) => total + words(block), 0) >= 600;
}
