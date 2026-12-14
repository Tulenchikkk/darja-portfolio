import { readdir, readFile, writeFile, stat } from "node:fs/promises";
import path from "node:path";

const ROOT = path.resolve("portfolio");
const OUT = path.resolve("portfolio-index.json");
const categories = new Set(["social", "board-games", "print", "websites"]);
const imageExt = /\.(avif|webp|png|jpe?g|gif)$/i;

async function walk(dir) {
  let entries;
  try { entries = await readdir(dir, { withFileTypes: true }); } catch { return []; }
  const out = [];
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...await walk(full));
    else out.push(full);
  }
  return out;
}
const projects = [];
for (const category of categories) {
  const categoryDir = path.join(ROOT, category);
  let dirs = [];
  try { dirs = await readdir(categoryDir, { withFileTypes: true }); } catch { continue; }
  for (const dir of dirs.filter(x => x.isDirectory())) {
    const folder = path.join(categoryDir, dir.name);
    const metaPath = path.join(folder, "project.json");
    try {
      const meta = JSON.parse(await readFile(metaPath, "utf8"));
      if (!meta.title) throw new Error("missing title");
      const all = await walk(folder);
      const rel = file => "./" + path.relative(process.cwd(), file).split(path.sep).join("/");
      const images = all.filter(f => imageExt.test(f)).map(rel);
      const pdf = all.find(f => /\.pdf$/i.test(f));
      const cover = meta.cover ? "./" + path.relative(process.cwd(), path.resolve(folder, meta.cover)).split(path.sep).join("/") : (images[0] || "");
      projects.push({
        id: meta.id || `${category}/${dir.name}`,
        title: meta.title,
        category,
        description: meta.description || "",
        year: meta.year || "",
        role: meta.role || "",
        order: Number.isFinite(Number(meta.order)) ? Number(meta.order) : 9999,
        cover,
        images: meta.images ? meta.images.map(x => "./" + path.relative(process.cwd(), path.resolve(folder, x)).split(path.sep).join("/")) : images,
        ...(pdf ? { pdf: rel(pdf) } : {})
      });
    } catch (error) {
      console.warn(`Skipping ${metaPath}: ${error.message}`);
    }
  }
}
projects.sort((a,b) => a.order - b.order || a.title.localeCompare(b.title, "ru"));
await writeFile(OUT, JSON.stringify({ generatedAt: new Date().toISOString(), projects }, null, 2) + "\n");
console.log(`Generated ${OUT} with ${projects.length} projects.`);
