import { Fragment, type ReactNode } from "react";
import { articleAdIndex } from "@/lib/ads/article-placement";
import type { BlogBlock } from "@/lib/blog/types";

/** Text-only rendering: never interpret the legacy HTML body or inject HTML. */
export function ArticleBody({ blocks, advertisement }: { blocks: readonly BlogBlock[]; advertisement?: ReactNode }) {
  const adIndex = advertisement ? articleAdIndex(blocks) : null;
  return (
    <div className="chatnet-blog-prose">
      {blocks.map((block, index) => <Fragment key={index}>
        {index === adIndex && advertisement}
        {renderBlock(block)}
      </Fragment>)}
    </div>
  );
}

function renderBlock(block: BlogBlock) {
  switch (block.type) {
    case "paragraph": return <p>{block.text}</p>;
    case "heading": return block.level === 2 ? <h2>{block.text}</h2> : <h3>{block.text}</h3>;
    case "quote": return <blockquote>{block.text}</blockquote>;
    case "list": return block.ordered
      ? <ol>{block.items.map((item, idx) => <li key={idx}>{item}</li>)}</ol>
      : <ul>{block.items.map((item, idx) => <li key={idx}>{item}</li>)}</ul>;
    case "table": return (
      <div className="chatnet-blog-table-scroll">
        <table><thead><tr>{block.headers.map((text, idx) => <th key={idx} scope="col">{text}</th>)}</tr></thead>
          <tbody>{block.rows.map((row, idx) => <tr key={idx}>{row.map((text, cell) => <td key={cell}>{text}</td>)}</tr>)}</tbody></table>
      </div>
    );
  }
}
