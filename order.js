/** Deterministic view models. The fixture is always the original, unpaid snapshot. */
export const scenarios = [
  { id: 'received', step: 0, name: 'Заявка принята', hint: 'Товары ещё не подобраны' },
  { id: 'matching', step: 1, name: 'Подбор товаров', hint: 'Исходная заявка из задания' },
  { id: 'review', step: 2, name: 'Согласование', hint: 'Можно подтвердить часть заявки' },
  { id: 'confirmed', step: 3, name: 'Заявка подтверждена', hint: 'Покупатель согласовал 9 позиций' },
  { id: 'paid', step: 3, name: 'Оплата получена', hint: 'Та же заявка после оплаты' }
];

export const defaultScenario = 'matching';

export function makeOrder(source, id) {
  const scenario = scenarios.find(s => s.id === id) ?? scenarios.find(s => s.id === defaultScenario);
  const items = source.items.map(item => {
    if (scenario.step > 0) return { ...item };
    const { id, clientName, quantity, unit } = item;
    return {
      id, clientName, quantity, unit, status: 'pending', supplierName: null,
      supplierSku: null, shippingEta: null, unitPriceKopecks: null, lineTotalKopecks: null
    };
  });

  const matched = items.filter(item => item.status === 'matched');
  const totalKopecks = matched.length
    ? matched.reduce((sum, item) => sum + item.quantity * item.unitPriceKopecks, 0)
    : null;

  return {
    ...source, items, scenario, totalKopecks,
    processedCount: matched.length,
    totalCount: items.length,
    pendingCount: items.length - matched.length,
    invoice: scenario.step === 0 ? null : source.invoice,
    paymentStatus: scenario.step === 0 ? null : scenario.id === 'paid' ? 'paid' : source.paymentStatus
  };
}

const rubles = new Intl.NumberFormat('ru-RU', {
  style: 'currency', currency: 'RUB', minimumFractionDigits: 0, maximumFractionDigits: 2
});

export function money(kopecks) {
  return kopecks === null ? '—' : rubles.format(kopecks / 100);
}

const normalize = value => value.toLocaleLowerCase('ru').replaceAll('ё', 'е')
  .replace(/(\d)[×хx](?=\d)/gu, '$1 ')
  .replace(/[\s°.,\-/]+/gu, ' ').trim();

export function filterItems(items, filter, query) {
  const terms = normalize(query).split(' ');
  return items.filter(item => {
    if (filter !== 'all' && item.status !== filter) return false;
    const fields = [item.clientName, item.supplierName, item.supplierSku].filter(Boolean).join(' ');
    const haystack = normalize(fields);
    return terms.every(term => haystack.includes(term));
  });
}

export function shippingLabel(eta) {
  return eta?.replace(/(\d)-(\d)/, '$1–$2') ?? 'Уточняется';
}

