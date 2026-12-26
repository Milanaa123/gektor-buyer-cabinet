import { money, shippingLabel, scenarios } from './order.js';

export const icon = name => `<svg class="icon" aria-hidden="true"><use href="#${name}"/></svg>`;
const entities = { '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;', "'": '&#39;' };
const esc = value => String(value).replace(/[<>&"']/g, c => entities[c]);

export function scenarioMenu(selected) {
  return `<p>Показать этап заявки</p>` + scenarios.map(s => `
    <button data-scenario="${s.id}" aria-pressed="${s.id === selected}">
      <span><b>${s.name}</b><small>${s.hint}</small></span>
      ${s.id === selected ? icon('check') : ''}
    </button>`).join('');
}

export function timeline(step) {
  return ['Принята', 'Подбор<span class="long-step"> товаров</span>', 'Согласование', 'Подтверждена'].map((name, i) => {
    const done = i < step || (i === step && step === 3);
    return `<li class="${done ? 'done' : i === step ? 'current' : 'future'}"
                ${i === step ? 'aria-current="step"' : ''}>
      <span class="marker">${done ? icon('check') : ''}</span>
      <span>${done ? '<span class="sr-only">Пройдено. </span>' : ''}${name}</span>
    </li>`;
  }).join('');
}

export function progress({ scenario, processedCount: n, totalCount: count, items }) {
  const name = items.find(row => row.status === 'pending')?.clientName ?? '';
  const variants = {
    received: ['Заявка принята', 'Получили вашу заявку',
      `Проверим список из ${count} позиций и начнём подбор у поставщиков. От вас пока ничего не требуется.`],
    matching: ['В работе', `Подобрано ${n} из ${count} позиций`,
      `Ищем у поставщиков <button class="inline-link" data-pending>${esc(name.charAt(0).toLowerCase() + name.slice(1))}</button>.<br>От вас пока ничего не требуется.`],
    review: ['Нужно ваше решение', 'Проверьте предложение',
      `Можно подтвердить ${n} позиций сейчас. Последнюю подберём и согласуем отдельно.`],
    confirmed: ['Заявка подтверждена', `Согласовано ${n} позиций`,
      'После оплаты подготовим их к отгрузке. Тройник подберём отдельно. В демо платить не нужно.'],
    paid: ['Заявка подтверждена', 'Готовим товары к отгрузке',
      `Оплата за ${n} позиций получена. Тройник согласуем отдельно. Дополнительных действий не требуется.`]
  };
  const [badge, title, text] = variants[scenario.id];
  return `<span class="badge ${scenario.step === 3 ? 'green' : ''}">${badge}</span>
    <h2>${title}</h2><p>${text}</p>
    ${scenario.id === 'review' ? `<button class="accent small" data-dialog="confirm" aria-haspopup="dialog">Согласовать ${n} позиций</button>` : ''}`;
}

function download(invoice) {
  return `<a class="accent" href="./materials/${encodeURIComponent(invoice.filename)}" download="${esc(invoice.filename)}">
    ${icon('download')}Скачать счёт<span class="filetype">PDF</span>
  </a>`;
}

function preview(invoice) {
  return `<a class="outline preview" href="./materials/${encodeURIComponent(invoice.filename)}"
    target="_blank" rel="noopener" title="Открыть счёт в новой вкладке"
    aria-label="Открыть счёт в новой вкладке">${icon('eye')}</a>`;
}

export function bill({ processedCount: n, totalKopecks, invoice, paymentStatus, scenario }) {
  const paid = paymentStatus === 'paid';
  const provisional = scenario.step === 1;
  const text = provisional
    ? `За ${n} позиций. Сумма может измениться после подбора последней позиции.`
    : `В счёте ${n} позиций. Тройник DN160/110 в эту сумму не входит.`;
  if (!invoice) {
    return `<div class="bill-head"><h2>Сумма заявки</h2><span class="badge neutral">Нет счёта</span></div>
      <strong class="waiting">Рассчитываем</strong>
      <p>Покажем цены и сроки отгрузки, когда получим предложения поставщиков.</p>
      <button class="accent" disabled>${icon('docs')}Счёт пока не выставлен</button>
      <small>Оплата не требуется</small>`;
  }
  return `<div class="bill-head">
      <h2>${provisional ? 'Предварительная сумма' : 'Сумма по счёту'}</h2>
      <span class="badge ${paid ? 'green' : 'amber'}">${paid ? 'Оплачено' : 'Не оплачено'}</span>
    </div>
    <strong class="total">${money(totalKopecks)}</strong>
    <p>${text}</p>
    <div class="actions">${download(invoice)}${preview(invoice)}</div>
    <small>${paid ? 'Учебный PDF составлен до оплаты' : 'Учебный счёт · Не для оплаты'}</small>`;
}

function thumbnail(item) {
  if (item.status === 'pending') return `<span class="thumb unknown">${icon('box')}</span>`;
  const index = item.id - 1;
  return `<span class="thumb" aria-hidden="true">
    <span style="background-position:${index % 3 * 50}% ${Math.floor(index / 3) * 50}%"></span>
  </span>`;
}

function shipping(item) {
  if (!item.shippingEta) return '<span class="muted">Уточняется</span>';
  const eta = shippingLabel(item.shippingEta);
  const days = eta.replace(' рабочих ', ' раб. ').replace(' после оплаты', '');
  return `<span class="eta">${esc(days)}<small>после оплаты</small></span>`;
}

export function product(item) {
  const matched = item.status === 'matched';
  const label = (word) => `<span class="mobile-label">${word}</span>`;
  const pending = `<span class="pending-label">${icon('clock')}В подборе</span>`;
  return `<tr class="${matched ? '' : 'pending-row'}" data-id="${item.id}">
    <th scope="row">
      <div class="request">${thumbnail(item)}
        <div>${label('Ваша заявка')}<button class="item-link" data-show="${item.id}" aria-haspopup="dialog">${esc(item.clientName)}</button></div>
      </div>
    </th>
    <td class="offer">${label('Предложение поставщика')}
      ${matched ? `${esc(item.supplierName)}<small>Арт. ${esc(item.supplierSku)}</small>` : `${pending}<small>Предложения пока нет</small>`}
    </td>
    <td class="qty">${label('Кол-во')}${item.quantity}&nbsp;${esc(item.unit)}</td>
    <td class="price">${label('Цена за ед.')}${matched ? money(item.unitPriceKopecks) : '<span class="muted">Нет цены</span>'}</td>
    <td class="amount">${label('Сумма')}${matched ? money(item.lineTotalKopecks) : '<span class="muted">Не входит</span>'}</td>
    <td class="shipping">${label('Отгрузка')}${shipping(item)}</td>
    <td class="more" aria-hidden="true">${icon('next')}</td>
  </tr>`;
}

export function totals({ processedCount: n, totalKopecks, totalCount }) {
  if (!n) return 'Все позиции ожидают подбора. Итог пока не рассчитан.';
  return `<span>${icon('info')}${totalCount - n} позиция в подборе не включена в сумму</span>
    <div>Итого за ${n} позиций <strong>${money(totalKopecks)}</strong></div>`;
}

function field(title, value) {
  return `<div><dt>${title}</dt><dd>${esc(value)}</dd></div>`;
}

export function payerDetails({ payer }) {
  const data = [payer.name, 'ИНН ' + payer.inn, 'КПП ' + payer.kpp, payer.address, payer.email].join('\n');
  return `<h3>${esc(payer.name)}</h3>
    <dl>${field('ИНН', payer.inn)}${field('КПП', payer.kpp)}
      ${field('Адрес', payer.address)}${field('Эл. почта', payer.email)}</dl>
    <p>${esc(payer.note)}</p>
    <button class="outline full" data-copy="${esc(data)}">${icon('copy')}Скопировать реквизиты</button>`;
}

export function documents(order) {
  const { invoice, scenario, processedCount: n, totalKopecks } = order;
  return `${invoice ? `<h3>Счёт № ${esc(invoice.number)}</h3>
      <p>${n} позиций на ${money(totalKopecks)} · PDF</p>
      <div class="actions">${download(invoice)}${preview(invoice)}</div>
      <p>${esc(invoice.note)}${scenario.id === 'paid' ? ' Статус в PDF указан на момент выставления счёта.' : ''}</p>
      <hr>
      <h3>Позиции заявки</h3>
      <p>Исходный список товаров с предложениями поставщиков.</p>
      <a class="outline full" href="./materials/positions.csv" download="positions.csv">${icon('download')}Скачать таблицу CSV</a>`
    : '<h3>Документов пока нет</h3><p>Здесь появятся счёт и таблица с предложениями поставщиков.</p>'}`;
}

export function productDetails(item) {
  const matched = item.status === 'matched';
  return `<div class="item-title">${thumbnail(item)}<div>
      <small>Ваша заявка</small><h3>${esc(item.clientName)}</h3>
    </div></div>
    <dl>${field('Количество', item.quantity + ' ' + item.unit)}
      ${matched ? `${field('Предложение', item.supplierName)}
        ${field('Артикул', item.supplierSku)}
        ${field('Цена за ед.', money(item.unitPriceKopecks))}
        ${field('Сумма', money(item.lineTotalKopecks))}
        ${field('Отгрузка', shippingLabel(item.shippingEta))}`
      : `${field('Предложение', 'Ожидает подбора')}${field('Отгрузка', 'Уточняется')}`}
    </dl>
    <p>${matched ? 'Изображение товара условное. Срок указан до отгрузки, без учёта доставки.' : 'Цена и срок появятся после подбора. Эта позиция не включена в счёт и итог.'}</p>`;
}

export function approval({ processedCount: n, totalKopecks }) {
  return `<h3>${n} позиций на ${money(totalKopecks)}</h3>
    <p>Тройник DN160/110 45° остаётся в подборе. Его можно будет согласовать отдельно.</p>
    <p>Это демо. Подтверждение изменит только состояние страницы. Данные не отправляются, деньги не списываются.</p>
    <button class="accent full" id="approve">Подтвердить предложение</button>`;
}
