import {
  formatPrice,
  matchesQuery,
  sortRows,
  type PriceRow,
  type Rates,
  type SortDir,
  type SortKey,
} from '../lib/prices';

interface DomRow extends PriceRow {
  el: HTMLTableRowElement;
}

const SORT_LABEL: Record<SortKey, string> = {
  name: 'country',
  mini: 'Mini price',
  standard: 'Standard price',
};

const num = (v: string | undefined) => (v ? Number(v) : null);

function $<T extends Element>(selector: string, root: ParentNode = document): T {
  const el = root.querySelector<T>(selector);
  if (!el) throw new Error(`Price table: missing ${selector}`);
  return el;
}

/** Wires search, sorting and currency switching onto the server-rendered table. */
export function initPriceTable(): void {
  const form = document.querySelector<HTMLFormElement>('[data-toolbar]');
  const tbody = document.querySelector<HTMLTableSectionElement>('.table tbody');
  const ratesEl = document.getElementById('rates-data');
  if (!form || !tbody || !ratesEl) return;

  const rates = JSON.parse(ratesEl.textContent ?? '{}') as Rates;
  const search = $<HTMLInputElement>('#q', form);
  const currency = $<HTMLSelectElement>('#currency', form);
  const sortSelect = $<HTMLSelectElement>('#sort', form);
  const status = $<HTMLElement>('#status');
  const empty = $<HTMLElement>('[data-empty]');
  const emptyQuery = $<HTMLElement>('[data-empty-query]', empty);
  const headers = [...document.querySelectorAll<HTMLTableCellElement>('th[data-sort-key]')];

  const rows: DomRow[] = [...tbody.rows].map((el) => ({
    el,
    code: '',
    name: el.dataset.name ?? '',
    mini: num(el.dataset.mini),
    standard: num(el.dataset.standard),
  }));

  let key: SortKey = 'name';
  let dir: SortDir = 'asc';

  const applySort = () => {
    tbody.append(...sortRows(rows, key, dir).map((r) => r.el));
    sortSelect.value = `${key}-${dir}`;
    for (const th of headers) {
      if (th.dataset.sortKey === key)
        th.setAttribute('aria-sort', dir === 'asc' ? 'ascending' : 'descending');
      else th.removeAttribute('aria-sort');
    }
  };

  const applyFilter = () => {
    const query = search.value;
    let shown = 0;
    for (const r of rows) {
      const match = matchesQuery(r.name, query);
      r.el.hidden = !match;
      if (match) shown++;
    }
    empty.hidden = shown > 0;
    emptyQuery.textContent = query.trim();
    const order = `Sorted by ${SORT_LABEL[key]}, ${dir === 'asc' ? (key === 'name' ? 'A to Z' : 'lowest first') : key === 'name' ? 'Z to A' : 'highest first'}.`;
    status.textContent =
      shown === rows.length
        ? `Showing all ${rows.length} markets. ${order}`
        : `Showing ${shown} of ${rows.length} markets. ${order}`;
  };

  const applyCurrency = () => {
    const code = currency.value in rates ? currency.value : 'EUR';
    for (const el of document.querySelectorAll<HTMLElement>('[data-eur]')) {
      el.textContent = formatPrice(Number(el.dataset.eur), code, rates);
    }
    for (const el of document.querySelectorAll('[data-currency-label]')) el.textContent = code;
  };

  form.addEventListener('submit', (e) => e.preventDefault());
  search.addEventListener('input', applyFilter);
  currency.addEventListener('change', applyCurrency);
  sortSelect.addEventListener('change', () => {
    const [k, d] = sortSelect.value.split('-') as [SortKey, SortDir];
    key = k;
    dir = d;
    applySort();
    applyFilter();
  });

  for (const th of headers) {
    th.querySelector('button')?.addEventListener('click', () => {
      const next = th.dataset.sortKey as SortKey;
      dir = next === key && dir === 'asc' ? 'desc' : 'asc';
      key = next;
      applySort();
      applyFilter();
    });
  }

  empty.querySelector('[data-clear]')?.addEventListener('click', () => {
    search.value = '';
    applyFilter();
    search.focus();
  });

  // Restore state the browser may have kept in the form after back/forward navigation.
  sortSelect.dispatchEvent(new Event('change'));
  applyCurrency();
}
