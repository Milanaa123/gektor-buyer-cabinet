import { defaultScenario, filterItems, makeOrder } from './order.js';
import * as view from './views.js';

const $ = selector => document.querySelector(selector);
const filters = [...document.querySelectorAll('[data-filter]')];
const query = $('#query');
const dialog = $('#dialog');
const menu = $('#scenarios');
const demo = $('#demo');

let source;
let order;
let filter = 'all';
let feedbackTimer;

function showFeedback(message) {
  const box = dialog.open ? $('.feedback') : $('#toast');
  clearTimeout(feedbackTimer);
  $('#toast').textContent = $('.feedback').textContent = '';
  box.textContent = message;
  feedbackTimer = setTimeout(() => { box.textContent = ''; }, 2500);
}

async function copy(text) {
  try {
    await navigator.clipboard.writeText(text);
    showFeedback('Скопировано');
  } catch {
    // When the clipboard API is blocked, leave selectable text in the dialog.
    const manual = document.createElement('textarea');
    manual.readOnly = true;
    manual.value = text;
    manual.setAttribute('aria-label', 'Текст для копирования');
    openDialog('Скопируйте текст вручную', '');
    $('#dialog-body').append(manual);
    manual.select();
  }
}

function renderTable() {
  const visible = filterItems(order.items, filter, query.value);
  const counts = { all: order.totalCount, pending: order.pendingCount, matched: order.processedCount };
  for (const button of filters) {
    const key = button.dataset.filter;
    button.setAttribute('aria-pressed', String(key === filter));
    button.querySelector('span').textContent = counts[key];
  }
  $('#clear').hidden = !query.value;
  $('#result-count').textContent = `Показано позиций: ${visible.length} из ${order.totalCount}`;
  $('#product-table').hidden = visible.length === 0;
  $('#empty').hidden = visible.length !== 0;
  $('#rows').innerHTML = visible.map(view.product).join('');
}

function resetTable(nextFilter = 'all') {
  filter = nextFilter;
  query.value = '';
  renderTable();
}

function renderOrder(id) {
  order = makeOrder(source, id);
  $('#status').innerHTML = view.progress(order);
  $('#steps').innerHTML = view.timeline(order.scenario.step);
  $('#invoice').innerHTML = view.bill(order);
  $('#table-foot').innerHTML = view.totals(order);
  menu.innerHTML = view.scenarioMenu(order.scenario.id);
  resetTable();
}

function scenarioFromURL() {
  return new URL(location.href).searchParams.get('scenario') ?? defaultScenario;
}

function changeScenario(id) {
  if (order.scenario.id === id) return;
  const url = new URL(location.href);
  if (id === defaultScenario) url.searchParams.delete('scenario');
  else url.searchParams.set('scenario', id);
  url.hash = '';
  history.pushState(null, '', url);
  renderOrder(id);
  demo.focus({ preventScroll: true });
}

function toggleMenu(show, restoreFocus = false) {
  menu.hidden = !show;
  demo.setAttribute('aria-expanded', String(show));
  if (show) menu.querySelector('[aria-pressed=true]').focus({ preventScroll: true });
  else if (restoreFocus) demo.focus({ preventScroll: true });
}

function openDialog(title, html) {
  $('#dialog-title').textContent = title;
  $('#dialog-body').innerHTML = html;
  $('.feedback').textContent = '';
  if (!dialog.open) dialog.showModal();
  dialog.scrollTop = 0;
}

function handleClick(event) {
  const target = event.target;
  if (!target.closest('.switcher')) toggleMenu(false);
  if (target.closest('#demo')) return toggleMenu(menu.hidden);
  const option = target.closest('[data-scenario]');
  if (option) {
    toggleMenu(false, true);
    return changeScenario(option.dataset.scenario);
  }
  const action = target.closest('button');
  if (action?.matches('[data-copy]')) return copy(action.dataset.copy);
  if (action?.matches('[data-filter]')) {
    filter = action.dataset.filter;
    return renderTable();
  }
  if (action?.matches('[data-pending]')) {
    resetTable('pending');
    $('[data-filter=pending]').focus({ preventScroll: true });
    $('#positions').scrollIntoView({ block: 'start' });
    return;
  }
  if (action?.dataset.dialog === 'docs') return openDialog('Документы', view.documents(order));
  if (action?.dataset.dialog === 'payer') return openDialog('Реквизиты плательщика', view.payerDetails(order));
  if (action?.dataset.dialog === 'confirm') return openDialog('Согласовать предложение?', view.approval(order));
  if (action?.id === 'approve') {
    dialog.close();
    changeScenario('confirmed');
    return showFeedback('Предложение подтверждено в демо');
  }
  if (action?.id === 'dismiss') return dialog.close();
  if (action?.id === 'clear') {
    query.value = '';
    query.focus();
    return renderTable();
  }
  if (action?.id === 'reset') {
    resetTable();
    return query.focus();
  }
  const row = target.closest('tr[data-id]');
  if (row && !window.getSelection()?.toString()) {
    const item = order.items.find(item => item.id === Number(row.dataset.id));
    row.querySelector('button').focus({ preventScroll: true });
    openDialog(`Позиция № ${item.id}`, view.productDetails(item));
  }
}

function bindEvents() {
  document.addEventListener('click', handleClick);
  document.addEventListener('focusin', e => {
    if (!menu.hidden && !e.target.closest('.switcher')) toggleMenu(false);
  });
  document.addEventListener('keydown', e => {
    if (menu.hidden) return;
    if (e.key === 'Escape') return toggleMenu(false, true);
    const list = [...menu.querySelectorAll('button')];
    const index = list.indexOf(document.activeElement);
    const next = { ArrowDown: index + 1, ArrowUp: index - 1, Home: 0, End: list.length - 1 }[e.key];
    if (next !== undefined) {
      e.preventDefault();
      list[(next + list.length) % list.length].focus();
    }
  });
  dialog.addEventListener('click', e => {
    if (e.target !== dialog) return;
    const rect = dialog.getBoundingClientRect();
    if (e.clientX < rect.left || e.clientX > rect.right || e.clientY < rect.top || e.clientY > rect.bottom) {
      dialog.close();
    }
  });
  query.addEventListener('input', renderTable);
  window.addEventListener('popstate', () => {
    if (dialog.open) dialog.close();
    toggleMenu(false);
    renderOrder(scenarioFromURL());
  });
}

async function init() {
  try {
    const response = await fetch('./materials/order.json');
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    source = await response.json();
    document.title = `Заявка № ${source.number} · Гектор`;
    $('#title').textContent = `Заявка №\u00a0${source.number}`;
    $('#company').textContent = source.payer.name;
    $('#copy-order').dataset.copy = source.number;
    renderOrder(scenarioFromURL());
    bindEvents();
    $('#loading').hidden = true;
    $('main').hidden = $('#nav').hidden = false;
  } catch (error) {
    console.error('Ошибка загрузки заявки', error);
    $('#loading').innerHTML = '<p>Не удалось загрузить заявку. Проверьте соединение и попробуйте ещё раз.</p><button class="outline">Повторить</button>';
    $('#loading button').addEventListener('click', () => location.reload());
  }
}
init();
