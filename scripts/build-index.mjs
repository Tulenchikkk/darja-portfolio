import { readdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';

const ROOT = path.resolve('portfolio/works');
const COVERS_ROOT = path.resolve('portfolio/covers');
const CONFIG_PATH = path.resolve('site.json');
const OUT = path.resolve('site-data.json');
const IMAGE_EXT = /\.(avif|webp|png|jpe?g|gif|svg)$/i;
const ASSET_EXT = /\.(avif|webp|png|jpe?g|gif|svg|pdf)$/i;

const config = JSON.parse(await readFile(CONFIG_PATH, 'utf8'));
const projects = [];
const toUrl = file => './' + path.relative(process.cwd(), file).split(path.sep).join('/');
const titleFromSlug = slug => slug
  .replace(/[-_]+/g, ' ')
  .replace(/([a-zа-яё])([A-ZА-ЯЁ])/g, '$1 $2')
  .replace(/\s+/g, ' ')
  .trim()
  .replace(/^./u, c => c.toLocaleUpperCase('ru'));

async function list(dir) {
  try { return await readdir(dir, { withFileTypes: true }); }
  catch { return []; }
}
async function collectAssets(dir) {
  const found = [];
  for (const entry of await list(dir)) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) found.push(...await collectAssets(full));
    else if (ASSET_EXT.test(entry.name) && !entry.name.startsWith('.')) found.push(full);
  }
  const collator = new Intl.Collator('en', { numeric: true, sensitivity: 'base' });
  return found.sort((a,b) => {
    const an = path.basename(a).normalize('NFC');
    const bn = path.basename(b).normalize('NFC');
    const aPreview = /\[catan\]/i.test(an);
    const bPreview = /\[catan\]/i.test(bn);
    if (aPreview !== bPreview) return aPreview ? 1 : -1;
    return collator.compare(an, bn) ||
      collator.compare(path.relative(dir, a).normalize('NFC'), path.relative(dir, b).normalize('NFC'));
  });
}

for (const category of config.categories || []) {
  const categoryDir = path.join(ROOT, category.folder);
  for (const entry of await list(categoryDir)) {
    if (!entry.isDirectory() || entry.name.startsWith('.')) continue;
    const folder = path.join(categoryDir, entry.name);
    const assets = await collectAssets(folder);
    const relativeKey = `${category.id}/${entry.name}`;
    const extra = (config.projects && config.projects[relativeKey]) || {};
    const images = assets.filter(file => IMAGE_EXT.test(file) && !/^cover\.(avif|webp|png|jpe?g|gif|svg)$/i.test(path.basename(file)));
    // Optional manual sequence: site.json -> projects["category/project"].imageOrder.
    // Listed names appear first in exactly that order; remaining images use natural filename order.
    if (Array.isArray(extra.imageOrder) && extra.imageOrder.length) {
      const rank = new Map(extra.imageOrder.map((name, index) => [String(name).normalize('NFC'), index]));
      images.sort((a,b) => {
        const an = path.basename(a).normalize('NFC');
        const bn = path.basename(b).normalize('NFC');
        const ar = rank.has(an) ? rank.get(an) : Number.MAX_SAFE_INTEGER;
        const br = rank.has(bn) ? rank.get(bn) : Number.MAX_SAFE_INTEGER;
        return ar - br || an.localeCompare(bn, 'en', { numeric: true, sensitivity: 'base' });
      });
    }
    const pdf = assets.find(file => /\.pdf$/i.test(file));
    const coverCandidates = ['jpg','jpeg','png','webp','avif','gif','svg'].map(ext => path.join(COVERS_ROOT, category.folder, `${entry.name}.${ext}`));
    let coverFile = '';
    for (const candidate of coverCandidates) { try { await readFile(candidate); coverFile = candidate; break; } catch {} }
    // Also support a dedicated cover folder named after the project:
    // portfolio/covers/<category>/<project>/<image>.
    if (!coverFile) {
      const coverFolder = path.join(COVERS_ROOT, category.folder, entry.name);
      const coverAssets = (await collectAssets(coverFolder)).filter(file => IMAGE_EXT.test(file));
      coverFile = coverAssets[0] || '';
    }
    // Fallback order:
    // 1) separate cover file in portfolio/covers/<category>/<project>.<ext>
    // 2) first image inside portfolio/covers/<category>/<project>/
    // 3) cover.* inside the project folder (kept out of the gallery)
    // 4) first regular project image
    if (!coverFile) {
      coverFile = assets.find(file =>
        path.dirname(file) === folder &&
        /^cover\.(avif|webp|png|jpe?g|gif|svg)$/i.test(path.basename(file))
      ) || '';
    }
    if (!coverFile) coverFile = images[0] || '';
    if (!images.length && !pdf && !coverFile) continue;
    projects.push({
      id: relativeKey,
      title: extra.title || titleFromSlug(entry.name),
      category: category.id,
      description: extra.description || '',
      year: extra.year || '',
      role: extra.role || '',
      order: Number.isFinite(Number(extra.order)) ? Number(extra.order) : 9999,
      cover: coverFile ? toUrl(coverFile) : '',
      images: images.map(toUrl),
      ...(pdf ? { pdf: toUrl(pdf) } : {})
    });
  }
}
projects.sort((a,b) => a.order - b.order || a.title.localeCompare(b.title, 'ru'));
await writeFile(OUT, JSON.stringify({ site: config.site || {}, categories: config.categories || [], projects }, null, 2) + '\n');
console.log(`Generated ${OUT}: ${projects.length} projects.`);
