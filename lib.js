// Pure logic: no DOM. Used by app.js and by the tests.

export const SORTS = ['cat', 'az', 'za'];

export function normalize(value) {
  return String(value ?? '').normalize('NFC').toLowerCase().trim();
}

const collator = new Intl.Collator('th', { numeric: true, sensitivity: 'base' });

// 0 = digit, 1 = English letter, 2 = Thai, 3 = anything else
export function scriptGroup(name) {
  const c = String(name).trim().charAt(0);
  if (/[0-9]/.test(c)) return 0;
  if (/[a-z]/i.test(c)) return 1;
  if (/[\u0E00-\u0E7F]/.test(c)) return 2;
  return 3;
}

// Digits → A–Z → ก–ฮ, then natural order inside a group (Food#2 before Food#10)
export function compareNames(a, b) {
  return scriptGroup(a) - scriptGroup(b) || collator.compare(a.trim(), b.trim());
}

const asList = (v) => (Array.isArray(v) ? v.map(String) : []);

// Checks the config file and builds the lists the page uses.
// Bad entries are skipped and reported in `warnings`, so one mistake never breaks the page.
export function prepare(data) {
  const warnings = [];
  const shop = {
    name: String(data?.shop?.name ?? ''),
    tagline: String(data?.shop?.tagline ?? ''),
    igUrl: String(data?.shop?.igUrl ?? ''),
  };

  const categories = [];
  const byKey = new Map();
  (Array.isArray(data?.categories) ? data.categories : []).forEach((c, i) => {
    const key = String(c?.key ?? '').trim();
    const label = String(c?.label ?? '').trim();
    if (!key || !label) return warnings.push(`categories[${i}]: ต้องมีทั้ง key และ label`);
    if (byKey.has(key)) return warnings.push(`categories[${i}]: key "${key}" ซ้ำ`);
    const cat = { key, label, keywords: asList(c.keywords) };
    byKey.set(key, cat);
    categories.push(cat);
  });

  const items = [];
  (Array.isArray(data?.highlights) ? data.highlights : []).forEach((h, i) => {
    const name = String(h?.name ?? '').trim();
    const link = String(h?.link ?? '').trim();
    const where = `highlights[${i}]${name ? ` "${name}"` : ''}`;
    if (h?.hidden === true) return;
    if (!name) return warnings.push(`${where}: ไม่มี name`);
    if (!link.startsWith('https://')) return warnings.push(`${where}: link ต้องขึ้นต้นด้วย https://`);
    const cat = byKey.get(String(h.category ?? ''));
    if (!cat) return warnings.push(`${where}: ไม่มีหมวด "${h.category}" ใน categories`);
    const keywords = asList(h.keywords);
    items.push({
      name,
      link,
      category: cat.key,
      categoryLabel: cat.label,
      haystack: normalize([name, cat.key, cat.label, ...cat.keywords, ...keywords].join(' ')),
    });
  });

  return { shop, categories, items, warnings };
}

export function tokenize(q) {
  return normalize(q).split(/\s+/).filter(Boolean);
}

export function matchesQuery(item, tokens) {
  return tokens.every((t) => item.haystack.includes(t));
}

export function filterHighlights(items, { q = '', cat = 'all' } = {}) {
  const tokens = tokenize(q);
  return items.filter((i) => (cat === 'all' || i.category === cat) && matchesQuery(i, tokens));
}

// Count per category among the items that match the search text (ignores the chosen category)
export function countByCategory(items, q = '') {
  const tokens = tokenize(q);
  const counts = { all: 0 };
  for (const i of items) {
    if (!matchesQuery(i, tokens)) continue;
    counts.all += 1;
    counts[i.category] = (counts[i.category] ?? 0) + 1;
  }
  return counts;
}

export function sortHighlights(items, sort, categories = []) {
  const list = [...items];
  if (sort === 'za') return list.sort((a, b) => compareNames(b.name, a.name));
  if (sort === 'az') return list.sort((a, b) => compareNames(a.name, b.name));
  const order = new Map(categories.map((c, i) => [c.key, i]));
  return list.sort(
    (a, b) => (order.get(a.category) ?? 0) - (order.get(b.category) ?? 0) || compareNames(a.name, b.name),
  );
}

// Consecutive runs of the same category, for headings in "by category" mode
export function groupByCategory(sortedItems) {
  const groups = [];
  for (const item of sortedItems) {
    const last = groups[groups.length - 1];
    if (last && last.key === item.category) last.items.push(item);
    else groups.push({ key: item.category, label: item.categoryLabel, items: [item] });
  }
  return groups;
}

export function readState(search, categories) {
  const p = new URLSearchParams(search);
  const cat = p.get('cat');
  const sort = p.get('sort');
  return {
    q: p.get('q') ?? '',
    cat: categories.some((c) => c.key === cat) ? cat : 'all',
    sort: SORTS.includes(sort) ? sort : 'cat',
  };
}

export function writeState({ q, cat, sort }) {
  const p = new URLSearchParams();
  if (q.trim()) p.set('q', q.trim());
  if (cat !== 'all') p.set('cat', cat);
  if (sort !== 'cat') p.set('sort', sort);
  const s = p.toString();
  return s ? `?${s}` : '';
}
