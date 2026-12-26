import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { defaultScenario, filterItems, makeOrder, money, scenarios } from '../dist/order.js';
import * as view from '../dist/views.js';

const file = name => readFileSync(new URL('../dist/materials/' + name, import.meta.url));
const source = JSON.parse(file('order.json'));
const actual = makeOrder(source, defaultScenario);
const ids = result => result.map(item => item.id);
const spaces = value => value.replace(/\s+/g, ' ');

test('Исходные наименования, количества, цены и сроки совпадают с CSV', () => {
  // CSV here has one record per line. Quoted cells may contain commas.
  const [header, ...lines] = file('positions.csv').toString('utf8').trim().split(/\r?\n/);
  const fields = header.split(',');
  assert.equal(lines.length, 10);
  lines.forEach((line, i) => {
    const cells = line.split(/,(?=(?:[^"]*"[^"]*")*[^"]*$)/).map(s => s.replace(/^"|"$/g, ''));
    assert.deepEqual(fields.map(key => String(actual.items[i][key] ?? '')), cells);
  });
});

test('Заявка 853933 — сумма по 9 из 10 строк в целых копейках', () => {
  assert.equal(actual.number, '853933');
  assert.equal(actual.currency, 'RUB');
  assert.equal(actual.totalCount, 10);
  assert.equal(actual.processedCount, 9);
  assert.equal(actual.pendingCount, 1);
  const priced = actual.items.filter(i => i.status === 'matched');
  for (const item of priced) {
    assert.ok(Number.isSafeInteger(item.unitPriceKopecks));
    assert.equal(item.lineTotalKopecks, item.quantity * item.unitPriceKopecks);
  }
  assert.equal(priced.reduce((sum, i) => sum + i.lineTotalKopecks, 0), 13_178_600);
  assert.equal(actual.totalKopecks, 13_178_600);
  assert.equal(actual.totalKopecks, source.totalKopecks);
  assert.equal(spaces(money(actual.totalKopecks)), '131 786 ₽');
});

test('Сумма вычисляется по ценам и количеству, даже если итог в источнике устарел', () => {
  const changed = structuredClone(source);
  changed.items[0].quantity++;
  assert.equal(makeOrder(changed, 'matching').totalKopecks, source.totalKopecks + 203_800);
});

test('Тройник № 10 ожидает предложения, без нулей и выдуманной цены', () => {
  const [pending] = filterItems(actual.items, 'pending', '');
  assert.equal(pending.id, 10);
  assert.equal(pending.quantity, 4);
  for (const key of ['supplierName', 'supplierSku', 'unitPriceKopecks', 'lineTotalKopecks', 'shippingEta']) {
    assert.equal(pending[key], null);
  }
  const html = view.product(pending);
  assert.match(html, /В подборе/);
  assert.match(html, /Нет цены/);
  assert.doesNotMatch(html, /₽|null|undefined|NaN/);
});

test('Для отгрузки показаны оба интервала после оплаты', () => {
  for (const row of actual.items.filter(i => i.status === 'matched')) {
    assert.match(view.product(row), row.id <= 7 ? /2–3 раб\. дня/ : /5–7 раб\. дней/);
    assert.match(view.product(row), /после оплаты/);
  }
});

test('Поиск учитывает названия обеих сторон и артикул, сохраняя исходный список', () => {
  const original = structuredClone(actual);
  assert.deepEqual(ids(filterItems(actual.items, 'all', 'sinikon')), [1]);
  assert.deepEqual(ids(filterItems(actual.items, 'all', '  Demo-008 ')), [8]);
  assert.deepEqual(ids(filterItems(actual.items, 'matched', 'тройник')), [5]);
  assert.deepEqual(ids(filterItems(actual.items, 'pending', 'ТРОЙНИК')), [10]);
  assert.deepEqual(ids(filterItems(actual.items, 'all', 'DN110x3,2')), [1]);
  assert.deepEqual(filterItems(actual.items, 'all', 'несуществующий'), []);
  assert.deepEqual(actual, original);
});

test('При получении нет счёта, цены и статуса оплаты, данные не перезаписываются', () => {
  const before = structuredClone(source);
  const initial = makeOrder(source, 'received');
  assert.equal(initial.totalKopecks, null);
  assert.equal(initial.invoice, null);
  assert.equal(initial.paymentStatus, null);
  assert.equal(initial.pendingCount, 10);
  assert.ok(initial.items.every(item => !item.supplierName && item.unitPriceKopecks === null));
  assert.doesNotMatch(view.bill(initial), /₽|download=/);
  assert.deepEqual(source, before);
});

test('Согласование меняет этап, платёж меняет только статус оплаты', () => {
  const review = makeOrder(source, 'review');
  const confirmed = makeOrder(source, 'confirmed');
  const paid = makeOrder(source, 'paid');
  assert.match(view.progress(review), /Согласовать 9 позиций/);
  assert.notEqual(review.scenario.step, confirmed.scenario.step);
  assert.equal(confirmed.paymentStatus, 'unpaid');
  assert.equal(confirmed.scenario.step, paid.scenario.step);
  assert.equal(paid.paymentStatus, 'paid');
  assert.equal(confirmed.totalKopecks, paid.totalKopecks);
  assert.equal(paid.pendingCount, 1);
  assert.match(view.bill(paid), /до оплаты/);
});

test('В каждом сценарии отмечен один текущий этап, неизвестный URL открывает исходное состояние', () => {
  assert.equal(makeOrder(source, 'unknown').scenario.id, 'matching');
  for (const { id, step } of scenarios) {
    const order = makeOrder(source, id);
    assert.equal(view.timeline(step).match(/aria-current="step"/g).length, 1);
    assert.doesNotMatch(view.progress(order) + view.bill(order), /undefined|NaN/);
  }
});

test('ИНН, КПП с ведущими нулями и адрес видны в реквизитах', () => {
  const html = view.payerDetails(actual);
  for (const key of ['name', 'inn', 'kpp', 'address', 'email']) {
    assert.ok(html.includes(source.payer[key]));
  }
});

test('Скачивание ведёт на исходный учебный PDF', () => {
  assert.equal(actual.invoice.number, 'DEMO-853933');
  assert.match(view.bill(actual), /href="\.\/materials\/invoice-demo\.pdf" download="invoice-demo\.pdf"/);
  const hash = createHash('sha256').update(file(actual.invoice.filename)).digest('hex');
  assert.equal(hash, '2ef1a0789df8505bd1e3615409a79b0af3f1978f07ba7931021730a383d8c7fd');
});

test('Текст из названий отображается как текст', () => {
  const html = view.product({ ...actual.items[0], clientName: '<b>Труба & муфта</b>' });
  assert.match(html, /&lt;b&gt;Труба &amp; муфта&lt;\/b&gt;/);
});
