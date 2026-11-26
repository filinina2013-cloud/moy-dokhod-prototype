// End-to-end check in Chromium: scenarios, calculations, host modes, layout at 320/390/430 and 200% text.
import { chromium } from 'playwright';
import assert from 'node:assert/strict';

const URL = 'file://' + process.cwd() + '/docs/index.html';
const KEY = 'my-income-prototype:v1';
const shot = (page, name) => page.screenshot({ path: `shots/${name}.png` });
const log = (...a) => console.log('✓', ...a);

const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, locale: 'ru-RU', hasTouch: true, reducedMotion: 'reduce' });
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', e => errors.push(e.message));
page.on('console', m => { if (m.type() === 'error' && !m.text().includes('Failed to load resource')) errors.push(m.text()); });
await page.goto(URL);
await page.waitForSelector('.phone .total');
assert.ok(await page.isChecked('text=Оболочка Telegram'), 'shell is on by default');
await shot(page, '00-default-shell');
await page.uncheck('text=Оболочка Telegram');
await page.waitForSelector('.total');

const stored = () => page.evaluate(k => JSON.parse(localStorage.getItem(k)), KEY);
const rub = s => Number(s.replace(/[^\d,]/g, '').replace(',', '.'));
const iso = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const today = iso(new Date());
const weekOf = s => { const d = new Date(s + 'T00:00'); const a = new Date(d); a.setDate(d.getDate() - (d.getDay() + 6) % 7); const b = new Date(a); b.setDate(a.getDate() + 6); return [iso(a), iso(b)]; };
const save = () => page.click('.bottom-bar .btn');

async function goBack() {
  if (await page.$('.nav-back')) await page.click('.nav-back');
  else await page.click('.tg-pill:has-text("Назад")');
}

async function checkTotals(label, { history = false } = {}) {
  const data = await stored();
  const [s, e] = weekOf(today);
  const inWeek = data.entries.filter(x => x.date >= s && x.date <= e);
  const kop = inWeek.reduce((a, x) => a + x.amountKop, 0), min = inWeek.reduce((a, x) => a + x.minutes, 0);
  assert.equal(rub(await page.textContent('.total')), kop / 100, `${label}: total`);
  const rate = await page.textContent('.metrics div:nth-child(2) dd');
  assert.equal(rub(rate), Math.round(kop / 100 / (min / 60)), `${label}: per hour`);
  const svcSum = (await page.$$eval('.svc-table tbody td:nth-child(2)', els => els.map(e => e.textContent))).reduce((a, t) => a + rub(t), 0);
  assert.equal(Math.round(svcSum * 100), kop, `${label}: services = total`);
  if (!(await page.$('.filter-chip'))) {
    // overview lists the 3 latest days; «Все записи» opens the whole period
    const days = [...new Set(inWeek.map(x => x.date))].sort().reverse();
    const recentKop = inWeek.filter(x => days.slice(0, 3).includes(x.date)).reduce((a, x) => a + x.amountKop, 0);
    const groupSum = (await page.$$eval('.group-label span:last-child', els => els.map(e => e.textContent))).reduce((a, t) => a + rub(t), 0);
    assert.equal(Math.round(groupSum * 100), recentKop, `${label}: recent list`);
    assert.equal(!!(await page.$('.all-btn')), days.length > 3, `${label}: all button`);
    if (history && days.length > 3) {
      await page.click('.all-btn');
      await page.waitForSelector('.history');
      const all = (await page.$$eval('.history .group-label span:last-child', els => els.map(e => e.textContent))).reduce((a, t) => a + rub(t), 0);
      assert.equal(Math.round(all * 100), kop, `${label}: history = total`);
      await goBack();
      await page.waitForSelector('.summary');
    }
  }
  assert.equal(await page.$$eval('.col .bar', els => els.length), new Set(inWeek.map(x => x.date)).size, `${label}: bars`);
  log(label, `${kop / 100} ₽, ${min} мин, ${rate}`);
  return { kop, count: data.entries.length };
}

// 1. overview
const before = await checkTotals('overview', { history: true });
assert.ok(await page.$$eval('.col.future', els => els.every(b => b.disabled && !b.querySelector('.bar,.nodata'))));
assert.equal(await page.$('.navbar'), null, 'root has no back button');
{
  const data = await stored(); const [s0] = weekOf(today);
  const dayN = Math.round((new Date(today + 'T00:00') - new Date(s0 + 'T00:00')) / 864e5);
  const ps = new Date(s0 + 'T00:00'); ps.setDate(ps.getDate() - 7); const pe = new Date(ps); pe.setDate(ps.getDate() + dayN);
  const f = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const sum = (a, b) => data.entries.filter(e => e.date >= a && e.date <= b).reduce((x, e) => x + e.amountKop, 0);
  const delta = sum(s0, today) - sum(f(ps), f(pe));
  const txt = await page.textContent('.compare');
  if (delta > 0) assert.ok(txt.includes('больше') && rub(txt.split('чем')[0]) === delta / 100, 'comparison: ' + txt);
  else assert.ok(!txt.includes('меньше') && txt.includes('было'), 'decline is a neutral fact: ' + txt);
  assert.equal(!!(await page.$('.compare-ic')), delta > 0, 'arrow only for growth');
  log('comparison:', txt);
}
await shot(page, '01-overview');

// 2. form opens as nested screen
await page.click('.summary .btn-primary');
await page.waitForSelector('.form');
assert.equal(await page.$('.tabbar'), null, 'no tab bar on form');
assert.equal(await page.$$eval('.nav-back', e => e.length), 1, 'one back control');
assert.equal(await page.getAttribute('#f-amount', 'inputmode'), 'decimal');
assert.equal(await page.getAttribute('#f-hours', 'inputmode'), 'numeric');
assert.equal(await page.evaluate(() => document.activeElement.id), 'f-amount');
assert.equal(await page.inputValue('#f-date'), today);
await shot(page, '02-form-empty');
await save();
const errs = await page.$$eval('.field-error', els => els.map(e => e.textContent.trim()));
assert.equal(errs.length, 3, errs.join(' | '));
log('empty submit:', errs.join(' | '));
await shot(page, '03-form-errors');

// 3. service sheet, errors, live rate
await page.click('#f-service');
await page.waitForSelector('.sheet');
await shot(page, '04-service-sheet');
await page.click('.sheet .option >> text=Купер');
assert.equal(await page.$('.sheet'), null, 'sheet closes on pick');
assert.equal(await page.textContent('#f-service-value'), 'Купер');
await page.fill('#f-amount', '2 500,50');
await page.fill('#f-hours', '3');
await page.fill('#f-minutes', '75');
await page.locator('#f-minutes').blur();
assert.match(await page.textContent('#e-duration'), /от 0 до 59/);
assert.equal(await page.textContent('.rate-value'), '—');
await page.fill('#f-amount', '-10');
assert.match(await page.textContent('#e-amount'), /отрицательной/);
await page.fill('#f-amount', '2 500,50');
await page.fill('#f-minutes', '30');
assert.equal(rub(await page.textContent('.rate-value')), 714); // 2500.5 / 3.5 = 714.43
await page.click('.clear-btn');
assert.equal(await page.inputValue('#f-amount'), '');
await page.fill('#f-amount', '2 500,50');
await shot(page, '05-form-valid');
await page.evaluate(() => { const b = document.querySelector('.bottom-bar .btn'); b.click(); b.click(); });
await page.waitForSelector('.toast');
const after = await checkTotals('after add');
assert.equal(after.count, before.count + 1, 'one record despite double tap');
assert.equal(after.kop - before.kop, 250050);
await shot(page, '06-saved');

// 4. last service prefilled; other period opens; future date rejected
await page.click('.summary .btn-primary');
assert.equal(await page.textContent('#f-service-value'), 'Купер');
await page.fill('#f-amount', '1800');
await page.fill('#f-date', '2026-10-15');
await page.fill('#f-hours', '4');
await save();
await page.waitForSelector('.toast');
assert.match(await page.textContent('.period-label'), /12–18 октября/);
log('other period opened:', (await page.textContent('.period-label span')).trim());
await page.click('.period-label');
await page.waitForSelector('.sheet');
await shot(page, '06b-period-sheet');
{
  const heads = await page.$$eval('.sheet .period-group .group-label', e => e.map(x => x.textContent.trim()));
  assert.ok(heads.length >= 3 && new Set(heads).size === heads.length, 'weeks grouped by month: ' + heads);
  log('period sheet groups:', heads.join(', '));
}
{
  // a week with lower income than the one before: neutral fact, no arrow
  await page.locator('.sheet .period-group').first().locator('.option').nth(2).click();
  await page.waitForSelector('.compare');
  const t = await page.textContent('.compare');
  log('decline week:', t);
  if (t.includes('было')) assert.equal(await page.$('.compare-ic'), null, 'no down arrow');
  await page.click('.period-label'); await page.waitForSelector('.sheet');
}
await page.click('.sheet .btn-tinted');
assert.match(await page.textContent('.period-label'), /ноября|декабря/);
await page.click('.summary .btn-primary');
await page.fill('#f-date', '2099-01-01');
await save();
assert.match(await page.textContent('#e-date'), /Будущую/);
await page.click('.nav-back');
await page.waitForSelector('.action-sheet');
const sheetBtns = await page.$$eval('.action-sheet button', b => b.map(x => x.textContent));
assert.deepEqual(sheetBtns, ['Выйти без сохранения', 'Продолжить редактирование']);
await shot(page, '07-leave-sheet');
await page.click('.as-cancel');
assert.ok(await page.$('.form'), 'keep editing');
await page.click('.nav-back');
await page.click('.as-btn.destructive');
await page.waitForSelector('.overview');

// 5. edit
await page.click('.entry >> nth=0');
const count0 = (await stored()).entries.length;
await page.fill('#f-amount', '999');
await shot(page, '08-edit');
await save();
await page.waitForSelector('.toast');
assert.equal((await stored()).entries.length, count0);
assert.match(await page.textContent('.toast'), /Изменения сохранены/);
await checkTotals('after edit');
await page.click('.entry >> nth=0');
await page.click('.nav-back');
assert.equal(await page.$('.action-sheet'), null, 'no warning without changes');

// 5b. history: edit from the full list returns to the full list
if (await page.$('.all-btn')) {
  await page.click('.all-btn');
  await page.waitForSelector('.history');
  await page.click('.history .entry >> nth=-1');
  await page.fill('#f-amount', '1001');
  await save();
  await page.waitForSelector('.history');
  assert.match(await page.textContent('.toast'), /Изменения сохранены/);
  assert.ok(await page.$('.history .entry.flash'), 'edited record highlighted in history');
  await goBack();
  await page.waitForSelector('.summary');
  await checkTotals('after history edit');
  log('history edit ok');
}

// 6. delete + undo
await page.click('.entry >> nth=0');
await page.click('.destructive-row');
await page.waitForSelector('.action-sheet');
await shot(page, '09-delete-sheet');
await page.click('.as-btn.destructive');
await page.waitForSelector('.toast-btn');
assert.equal((await stored()).entries.length, count0 - 1);
await checkTotals('after delete');
await page.click('.toast-btn');
assert.equal((await stored()).entries.length, count0);

// 7. day selection filters the list, total stays for the period
const totalBefore = await page.textContent('.total');
const col = page.locator('.col:has(.bar)').first();
await col.click();
await page.waitForSelector('.filter-chip');
const daySum = rub(await page.textContent('.day-group .group-label span:last-child'));
{ // tooltip over the selected column shows the same day, inside the chart
  await page.waitForSelector('.chart-tip');
  assert.equal(rub((await page.textContent('.chart-tip-line')).split('·')[0]), daySum, 'tooltip sum = day sum');
  const tipBox = await page.locator('.chart-tip').boundingBox(); const chartBox = await page.locator('.chart').boundingBox();
  assert.ok(tipBox.x >= chartBox.x - 1 && tipBox.x + tipBox.width <= chartBox.x + chartBox.width + 1, 'tooltip inside chart');
  log('tooltip:', (await page.textContent('.chart-tip')).replace(/\s+/g, ' '));
}
const listSum = (await page.$$eval('.entry .row-value', e => e.map(x => x.textContent))).reduce((a, t) => a + rub(t), 0);
assert.equal(Math.round(listSum * 100), Math.round(daySum * 100), 'filtered list = day sum');
assert.equal(await page.$$eval('.day-group', e => e.length), 1);
assert.equal(await page.textContent('.total'), totalBefore, 'period total unchanged');
await page.locator('.filter-chip').scrollIntoViewIfNeeded();
await shot(page, '10-day-selected');
await page.click('.filter-chip');
assert.equal(await page.$('.filter-chip'), null);
assert.equal(await page.$('.chart-tip'), null, 'chip clears the tooltip too');
assert.ok((await page.$$eval('.day-group', e => e.length)) > 1, 'list restored');
log('day filter + reset ok');

// 8. month: 7-day chunks, all columns fit
await page.evaluate(() => document.querySelector('.app-scroll').scrollTo(0, 0));
await page.click('.segment >> text=Месяц');
{
  const w = await page.evaluate(() => { const s = document.querySelector('.chart-scroller'); return { cols: document.querySelectorAll('.col').length, scroll: s.scrollWidth > s.clientWidth + 1, minW: Math.min(...[...document.querySelectorAll('.col')].map(c => c.getBoundingClientRect().width)) }; });
  assert.equal(w.cols, 5); assert.equal(w.scroll, false); assert.ok(w.minW >= 44, 'week columns ≥ 44');
  const data = await stored(); const d = new Date(); const ym = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
  const monthKop = data.entries.filter(e => e.date.startsWith(ym)).reduce((a, e) => a + e.amountKop, 0);
  assert.equal(rub(await page.textContent('.total')), monthKop / 100);
  await page.locator('.col:has(.bar)').nth(1).click();
  await page.waitForSelector('.filter-chip');
  const range = (await page.textContent('.filter-chip')).trim();
  const listed = (await page.$$eval('.entry .row-value', e => e.map(x => x.textContent))).reduce((a, t) => a + rub(t), 0);
  const groups = (await page.$$eval('.day-group .group-label span:last-child', e => e.map(x => x.textContent))).reduce((a, t) => a + rub(t), 0);
  assert.equal(Math.round(listed * 100), Math.round(groups * 100), 'chunk list = chunk sum');
  log('weeks filter', range);
  await page.click('.filter-chip');
  await page.locator('.group').first().scrollIntoViewIfNeeded();
  await shot(page, '11-month');
}
await page.click('.period-nav .icon-btn >> nth=0');
await page.click('.period-label');
await page.click('.sheet .btn-tinted');
assert.ok(await page.isDisabled('.period-nav .icon-btn >> nth=1'));
await page.click('.segment >> text=Неделя');

// 9. widths, targets, 200% text
async function layout(tag) {
  const o = await page.evaluate(() => ({
    doc: document.documentElement.scrollWidth - innerWidth,
    boxes: [...document.querySelectorAll('.app-scroll, .screen, .card:not(.list), .group')].map(e => e.scrollWidth - e.clientWidth).filter(x => x > 1),
  }));
  assert.ok(o.doc <= 0 && o.boxes.length === 0, `${tag} overflow ${JSON.stringify(o)}`);
  const small = await page.$$eval('.app button:not(:disabled), .app input', els => els.filter(e => {
    if (e.classList.contains('sr-only')) return false;
    const r = e.getBoundingClientRect();
    // chart columns touch each other and are ~200px tall: the whole column is the target, so 24px wide is enough (WCAG 2.5.8)
    if (e.classList.contains('col')) return r.height < 43.5 || r.width < 24;
    return r.width && (r.height < 43.5 || r.width < 43.5);
  }).map(e => e.className + ':' + (e.textContent || e.id).trim().slice(0, 16)));
  assert.deepEqual(small, [], `${tag} targets`);
}
for (const w of [320, 390, 430]) {
  await page.setViewportSize({ width: w, height: 760 });
  await layout(`overview ${w}`);
  await shot(page, `12-width-${w}`);
  await page.click('.summary .btn-primary');
  await layout(`form ${w}`);
  if (w === 320) await shot(page, '13-form-320');
  await page.click('.nav-back');
  log('layout ok', w);
}
await page.setViewportSize({ width: 390, height: 844 });
await page.addStyleTag({ content: 'html{font-size:32px !important}' });
await page.waitForTimeout(200);
await layout('overview 200%');
await shot(page, '14-text-200');
await page.click('.summary .btn-primary');
await layout('form 200%');
await shot(page, '15-form-text-200');
await page.click('.nav-back');
await page.reload(); await page.waitForSelector('.total');
log('200% text ok');

// 10. Telegram demo shell: host owns back, main button and popups
await page.check('text=Оболочка Telegram');
await page.waitForSelector('.phone');
await page.click('.phone .summary .btn-primary');
await page.waitForSelector('.tg-main');
assert.equal(await page.$('.phone .nav-back'), null, 'no web back inside Telegram');
assert.equal(await page.$('.phone .bottom-bar'), null, 'no web save bar inside Telegram');
assert.ok(await page.isVisible('.tg-main'));
assert.match(await page.textContent('.tg-header'), /Назад/);
await page.fill('#f-amount', '700');
await page.click('.tg-header button');
await page.waitForSelector('.tg-popup');
await shot(page, '16-tg-popup');
await page.click('.tg-popup button.cancel');
await page.click('#f-service');
await page.click('.sheet .option >> text=Самокат');
await page.fill('#f-hours', '1');
await shot(page, '17-tg-form');
await page.click('.tg-main');
await page.waitForSelector('.phone .toast');
assert.equal(await page.$('.tg-main'), null, 'main button hidden on overview');
assert.match(await page.textContent('.tg-header'), /Закрыть/);
await shot(page, '18-tg-overview');
log('telegram host contract ok');

// 11. scenarios
await page.uncheck('text=Оболочка Telegram');
await page.check('text=Одна запись');
await page.waitForSelector('.total');
assert.equal(await page.$$eval('.entry', e => e.length), 1);
await shot(page, '19-one-entry');
await page.click('.period-nav .icon-btn >> nth=0');
assert.ok(await page.$('.empty-period'));
assert.equal(await page.textContent('.metrics div:nth-child(2) dd'), '—');
await shot(page, '20-empty-period');
await page.check('text=Нет ни одной записи');
await page.waitForSelector('.empty-first');
await shot(page, '21-no-records');
log('scenarios ok');

assert.deepEqual(errors, [], 'console errors: ' + errors.join('\n'));
await browser.close();
console.log('\nE2E passed');
