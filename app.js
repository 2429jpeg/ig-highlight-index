import {
  prepare, filterHighlights, countByCategory, sortHighlights, groupByCategory, readState, writeState,
} from './lib.js';

const $ = (id) => document.getElementById(id);
const el = {
  name: $('shop-name'), tagline: $('shop-tagline'), controls: $('controls'),
  q: $('q'), clear: $('clear'), chips: $('chips'), count: $('count'), sort: $('sort'),
  list: $('list'), empty: $('empty'), reset: $('reset'), error: $('error'), retry: $('retry'), errorIg: $('error-ig'),
};

let data = null;
let state = { q: '', cat: 'all', sort: 'cat' };

const ARROW = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 17 17 7M8 7h9v9"/></svg>';

function h(tag, props = {}, ...children) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (k === 'class') node.className = v;
    else if (k === 'html') node.innerHTML = v; // only used for our own static SVG
    else node.setAttribute(k, v);
  }
  for (const c of children) node.append(c);
  return node;
}

function renderChips(counts) {
  const all = [{ key: 'all', label: 'ทั้งหมด' }, ...data.categories];
  el.chips.replaceChildren(
    ...all.map((c) =>
      h('button', { type: 'button', class: 'chip', 'data-cat': c.key, 'aria-pressed': String(state.cat === c.key) },
        c.label, h('span', { class: 'n' }, String(counts[c.key] ?? 0)))),
  );
}

function card(item) {
  return h('li', {},
    h('a', { class: 'card', href: item.link, target: '_blank', rel: 'noopener' },
      h('span', { class: 'card-text' },
        h('span', { class: 'card-name' }, item.name),
        h('span', { class: 'card-cat' }, item.categoryLabel)),
      h('span', { class: 'card-go', html: ARROW })));
}

function render() {
  const counts = countByCategory(data.items, state.q);
  renderChips(counts);

  const results = sortHighlights(filterHighlights(data.items, state), state.sort, data.categories);
  el.count.textContent = `พบ ${results.length} รายการ`;
  el.clear.hidden = !state.q;
  el.empty.hidden = results.length > 0;

  if (state.sort === 'cat') {
    el.list.replaceChildren(
      ...groupByCategory(results).flatMap((g) => [
        h('h2', { class: 'group-title' }, g.label),
        h('ul', { class: 'cards' }, ...g.items.map(card)),
      ]),
    );
  } else {
    el.list.replaceChildren(h('ul', { class: 'cards' }, ...results.map(card)));
  }

  const qs = writeState(state);
  if (qs !== location.search) history.replaceState(null, '', location.pathname + qs);
}

function update(patch) {
  state = { ...state, ...patch };
  render();
}

el.q.addEventListener('input', () => update({ q: el.q.value }));
el.clear.addEventListener('click', () => {
  el.q.value = '';
  update({ q: '' });
  el.q.focus();
});
el.chips.addEventListener('click', (e) => {
  const btn = e.target.closest('.chip');
  if (btn) update({ cat: btn.dataset.cat });
});
el.sort.addEventListener('change', () => update({ sort: el.sort.value }));
el.reset.addEventListener('click', () => {
  el.q.value = '';
  update({ q: '', cat: 'all' });
});
el.retry.addEventListener('click', load);

// Line under the sticky bar only once it is stuck
new IntersectionObserver(([e]) => el.controls.classList.toggle('stuck', e.intersectionRatio < 1), {
  threshold: [1], rootMargin: '-1px 0px 0px 0px',
}).observe(el.controls);

async function load() {
  el.error.hidden = true;
  try {
    const res = await fetch('data/highlights.json', { cache: 'no-cache' });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    data = prepare(await res.json());
  } catch (err) {
    console.error('โหลด data/highlights.json ไม่สำเร็จ:', err);
    el.error.hidden = false;
    el.controls.hidden = true;
    return;
  }
  data.warnings.forEach((w) => console.warn('[highlights.json]', w));

  el.controls.hidden = false;
  const { shop } = data;
  if (shop.name) {
    document.title = `${shop.name} · รวมไฮไลต์`;
    el.name.replaceChildren(shop.igUrl
      ? h('a', { href: shop.igUrl, target: '_blank', rel: 'noopener' }, shop.name)
      : shop.name);
  }
  el.tagline.textContent = shop.tagline;
  if (shop.igUrl) el.errorIg.href = shop.igUrl;

  state = readState(location.search, data.categories);
  el.q.value = state.q;
  el.sort.value = state.sort;
  render();
}

load();
