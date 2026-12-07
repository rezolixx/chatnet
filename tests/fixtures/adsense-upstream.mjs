// Synthetic local content only. No production reads, writes or ad traffic.
import http from "node:http";
const paragraph = { type: "paragraph", text: "Ce contenu est une simulation locale pour vérifier la mise en page des articles et les emplacements publicitaires. ".repeat(20).trim() };
const blocks = [
  { type: "heading", level: 2, text: "Comprendre les discussions" }, paragraph,
  { type: "list", ordered: false, items: ["Une liste reste entière.", "Aucun bloc publicitaire dans ses éléments."] },
  { type: "heading", level: 2, text: "Une nouvelle section de lecture" }, paragraph,
  { type: "table", headers: ["Exemple", "Résultat"], rows: [["Contenu simulé", "Tableau préservé"]] },
];
export async function startAdSenseFixture(site) {
  const articles = Array.from({ length: 12 }, (_, index) => ({
    site_key: site, status: "published", slug: `guide-local-${index + 1}`,
    title: `Guide local ${index + 1}`, excerpt: "Article simulé uniquement pour la validation locale AdSense.",
    published_at: null, updated_at: "2026-01-01T00:00:00Z", image: null, blocks,
  }));
  articles.push({ ...articles[0], slug: "guide-court", title: "Guide court", blocks: [{ type: "heading", level: 2, text: "Section courte" }, { type: "paragraph", text: "Ce guide présente les règles de discussion. Respectez les autres membres, choisissez le salon adapté à votre sujet et consultez la charte de modération avant de publier." }] });
  const server = http.createServer((request, response) => {
    response.setHeader("Content-Type", "application/json");
    response.setHeader("Cache-Control", "no-store");
    const url = new URL(request.url, "http://localhost");
    const send = (value, status = 200) => { response.statusCode = status; response.end(JSON.stringify(value)); };
    if (!["GET", "HEAD"].includes(request.method)) return send({}, 405);
    if (url.pathname === `/api/sites/${site}/articles`) {
      if (url.searchParams.get("q") === "unavailable") return send({}, 503);
      const data = url.searchParams.get("q") === "few" ? articles.slice(0, 2) : url.searchParams.get("q") === "none" ? [] : articles;
      const page = Number(url.searchParams.get("page") || 1), size = Number(url.searchParams.get("per_page") || 6);
      return send({ data: data.slice((page - 1) * size, page * size), total: data.length, last_page: Math.max(1, Math.ceil(data.length / size)) });
    }
    if (url.pathname.startsWith(`/api/sites/${site}/articles/`)) {
      const article = articles.find((item) => item.slug === url.pathname.split("/").at(-1));
      return article ? send(article) : send({}, 404);
    }
    if (url.pathname === `/api/sites/${site}/sitemap-feed`) return send(articles.map((article) => ({ url: `https://${site}/blog/${article.slug}` })));
    if (url.pathname === "/api/channels") return send([]);
    if (url.pathname === "/api/members") return send({ data: [], last_page: 1 });
    return send({}, 404);
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  return { origin: `http://127.0.0.1:${server.address().port}`, close: () => new Promise((resolve) => server.close(resolve)) };
}
