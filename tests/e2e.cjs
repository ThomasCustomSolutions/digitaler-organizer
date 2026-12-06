// Ende-zu-Ende-Test mit Playwright gegen eine LEERE Datenbank (legt das erste Admin-Konto an).
// Aufruf: BASE_URL=http://localhost:3000 npm run test:e2e
const { chromium } = require('playwright');
const fs = require('fs');
const os = require('os'); const path = require('path');
const S = fs.mkdtempSync(path.join(os.tmpdir(), 'organizer-e2e-'));
const B = process.env.BASE_URL || 'http://localhost:3000';
(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 860 }, locale: 'de-DE', timezoneId: 'Europe/Berlin' });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push('pageerror ' + e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push('console ' + m.text()); });
  page.on('dialog', d => d.accept());
  const step = async (name, fn) => { try { await fn(); console.log('OK  ', name); } catch (e) { console.log('FAIL', name, e.message.split('\n')[0]); await (globalThis.cur||page).screenshot({ path: `${S}/fail-${name.replace(/\W+/g,'_')}.png` }); } };

  await step('setup', async () => {
    await page.goto(B + '/');
    await page.waitForURL('**/setup');
    await page.fill('input[name=firstName]', 'Thomas');
    await page.fill('input[name=lastName]', 'Muster');
    await page.fill('input[name=email]', 'admin@example.com');
    await page.fill('input[name=password]', 'geheim123');
    await page.fill('input[name=password2]', 'geheim123');
    await page.click('button[type=submit]');
    await page.waitForURL(B + '/');
    await page.getByText('Guten').or(page.getByText('Hallo,')).first().waitFor();
  });
  await step('create user', async () => {
    await page.goto(B + '/admin/nutzer');
    await page.getByRole('button', { name: 'Neuer Nutzer' }).click();
    await page.fill('input[name=firstName]', 'Anna');
    await page.fill('input[name=lastName]', 'Beispiel');
    await page.fill('input[name=email]', 'anna@example.com');
    await page.fill('input[name=password]', 'anna1234');
    await page.click('form button[type=submit]');
    await page.getByText('Anna Beispiel wurde angelegt.').waitFor();
  });
  await step('profile', async () => {
    await page.goto(B + '/einstellungen');
    await page.fill('input[name=company]', 'Muster AG');
    await page.fill('input[name=position]', 'Leitung');
    await page.fill('input[name=street]', 'Geheimweg 7');
    await page.fill('input[name=city]', 'Berlin');
    await page.fill('input[name=lastName]', 'Mustermann-Neu');
    await page.getByRole('button', { name: 'Speichern', exact: true }).last().click();
    await page.getByText('Gespeichert.').first().waitFor();
    await page.goto(B + '/kontakte?ansicht=team');
    await page.locator('main').getByText('Thomas Mustermann-Neu').first().waitFor();
    await page.getByText(/Leitung.*Muster AG/).first().waitFor();
  });
  await step('todos', async () => {
    await page.goto(B + '/aufgaben');
    if (await page.getByRole('button', { name: 'Mit Details' }).count()) throw new Error('old quick add still there');
    for (const t of ['Steuererklärung abgeben', 'Wocheneinkauf', 'Auto zum TÜV']) {
      await page.getByRole('button', { name: 'Neue Aufgabe' }).click();
      await page.fill('[role=dialog] input[name=title]', t);
      if (t === 'Auto zum TÜV') {
        // Mehrfach-Zuweisung: Anna sieht die Liste noch nicht und bekommt automatisch Zugriff
        await page.getByRole('checkbox', { name: /Thomas/ }).check();
        await page.getByRole('checkbox', { name: /Anna Beispiel/ }).check();
        await page.getByText('ohne Zugriff bekommen beim Speichern').waitFor();
      }
      await page.getByRole('button', { name: 'Anlegen', exact: true }).click();
      await page.getByRole('link', { name: t }).waitFor();
    }
    await page.getByText('Geteilt mit:').waitFor();
    await page.goto(B + '/aufgaben?filter=niemand');
    if (await page.getByRole('link', { name: 'Auto zum TÜV' }).count()) throw new Error('assigned task in "Nicht zugewiesen"');
    await page.getByRole('link', { name: 'Wocheneinkauf' }).waitFor();
    await page.goto(B + '/aufgaben');
    await page.getByRole('link', { name: 'Wocheneinkauf' }).click();
    await page.waitForURL('**/aufgaben/*');
    await page.selectOption('select[name=status]', 'IN_ARBEIT');
    await page.selectOption('select[name=priority]', 'HOCH');
    await page.fill('input[name=dueDate]', '2026-12-01');
    await page.getByRole('button', { name: 'Speichern' }).click();
    await page.waitForURL('**/aufgaben?liste=*');
    // Checkbox erledigt
    await page.getByRole('button', { name: 'Als erledigt markieren' }).first().click();
    await page.waitForTimeout(800);
    await page.reload();
    await page.screenshot({ path: `${S}/aufgaben.png` });
  });
  await step('list shared with anna by assignment', async () => {
    // Durch die Zuweisung oben ist die Liste schon für Anna freigegeben (bearbeiten)
    await page.getByRole('button', { name: /geteilt mit Anna Beispiel/ }).waitFor();
  });
  await step('contacts', async () => {
    await page.goto(B + '/kontakte/neu');
    await page.fill('input[name=firstName]', 'Max');
    await page.fill('input[name=lastName]', 'Mustermann');
    await page.fill('input[name=company]', 'Linovation GmbH');
    await page.fill('input[name=email]', 'max@example.com');
    await page.fill('input[name=mobile]', '+49 170 1234567');
    await page.fill('input[name=city]', 'Kiel');
    await page.check('input[name=favorite]');
    await page.click('button[type=submit]');
    await page.waitForURL(/kontakte\/c/);
    await page.goto(B + '/kontakte/neu');
    await page.fill('input[name=firstName]', 'Erika');
    await page.fill('input[name=lastName]', 'Gabler');
    await page.click('button[type=submit]');
    await page.waitForURL(/kontakte\/c/);
    await page.goto(B + '/kontakte?q=linov kiel');
    await page.getByText('Max Mustermann').waitFor();
    if (await page.getByText('Erika Gabler').count()) throw new Error('Suche zu breit');
    // Bearbeiten
    await page.getByText('Max Mustermann').click();
    await page.getByRole('link', { name: 'Bearbeiten' }).click();
    await page.fill('input[name=phone]', '0431 123');
    await page.getByRole('button', { name: 'Speichern' }).click();
    await page.getByText('0431 123').waitFor();
    await page.screenshot({ path: `${S}/kontakt.png` });
  });
  await step('calendar', async () => {
    await page.goto(B + '/kalender/neu');
    await page.fill('input[name=title]', 'Zahnarzt');
    await page.fill('input[name=location]', 'Praxis Dr. Weiß');
    await page.getByLabel('Erinnerung', { exact: true }).selectOption('60');
    await page.click('button[type=submit]');
    await page.waitForURL(/kalender\?tag=/);
    await page.getByText('Zahnarzt').first().waitFor();
    await page.getByRole('link', { name: /Zahnarzt.*Praxis/ }).click();
    await page.fill('input[name=title]', 'Zahnarzt Kontrolle');
    await page.getByRole('button', { name: 'Speichern' }).click();
    await page.waitForURL(/kalender\?tag=/);
    await page.getByText('Zahnarzt Kontrolle').first().waitFor();
    await page.screenshot({ path: `${S}/kalender.png` });
  });
  await step('documents', async () => {
    fs.writeFileSync(`${S}/Rechnung-Dezember.txt`, 'Rechnung 123');
    await page.goto(B + '/dokumente');
    await page.setInputFiles('input[name=files]', [`${S}/Rechnung-Dezember.txt`, path.join(__dirname, '../public/icons/icon-512.png')]);
    await page.selectOption('select[name=folder]', '__neu__');
    await page.fill('input[name=folder]', 'Finanzen 2026');
    await page.fill('input[name=tags]', 'Rechnung, wichtig');
    await page.locator('form button[type=submit]').click();
    await page.waitForURL('**/dokumente?ordner=*');
    await page.getByText('Rechnung-Dezember.txt').waitFor();
    await page.goto(B + '/dokumente?q=rechnung');
    await page.getByText('Rechnung-Dezember.txt').waitFor();
    await page.getByText('icon-512.png').waitFor(); // via tag
    const r = await page.request.get(B + '/api/dokumente/' + (await page.getByRole('link', { name: /Rechnung-Dezember/ }).getAttribute('href')).split('/').pop());
    if ((await r.text()) !== 'Rechnung 123') throw new Error('download content mismatch');
    await page.screenshot({ path: `${S}/dokumente.png` });
  });
  await step('dashboard', async () => {
    await page.goto(B + '/');
    await page.getByText('Zahnarzt Kontrolle').first().waitFor();
    await page.screenshot({ path: `${S}/dashboard.png`, fullPage: true });
  });
  await step('cron endpoint', async () => {
    const r1 = await page.request.get(B + '/api/cron/reminders');
    if (r1.status() !== 401) throw new Error('expected 401 got ' + r1.status());
    const r2 = await page.request.get(B + '/api/cron/reminders?key=' + (process.env.CRON_SECRET || 'dev-cron-secret'));
    console.log('     cron:', await r2.text());
  });
  // Anna
  const ctx2 = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'de-DE', timezoneId: 'Europe/Berlin' });
  const p2 = await ctx2.newPage();
  p2.on('pageerror', e => errors.push('anna pageerror ' + e.message));
  globalThis.cur = p2;
  await step('anna login + permissions', async () => {
    await p2.goto(B + '/login');
    await p2.fill('input[name=login]', 'anna@example.com');
    await p2.fill('input[name=password]', 'falsch');
    await p2.click('button[type=submit]');
    await p2.getByText('Anmeldedaten sind falsch.').waitFor();
    await p2.fill('input[name=password]', 'anna1234');
    await p2.click('button[type=submit]');
    await p2.waitForURL(B + '/');
    await p2.screenshot({ path: `${S}/mobil-dashboard.png` });
    await p2.goto(B + '/aufgaben');
    await p2.getByRole('link', { name: /Meine Aufgaben/ }).first().waitFor();
    const lists = await p2.locator('nav a[href^="/aufgaben?liste="]').count();
    if (lists < 2) throw new Error('shared list not visible, lists=' + lists);
    await p2.locator('nav a[href^="/aufgaben?liste="]').filter({ hasText: 'Meine Aufgaben' }).nth(1).click().catch(()=>{});
    await p2.goto(B + '/kontakte');
    if (await p2.getByText('Max Mustermann').count()) throw new Error('private contact visible to anna');
    const adm = await p2.goto(B + '/admin/nutzer');
    if (!p2.url().endsWith(B.replace('http://localhost:3000','') + '/') && !p2.url().endsWith(':3000/')) throw new Error('anna reached admin: ' + p2.url());
    await p2.goto(B + '/kalender');
    await p2.screenshot({ path: `${S}/mobil-kalender.png` });
    await p2.goto(B + '/aufgaben');
    await p2.screenshot({ path: `${S}/mobil-aufgaben.png` });
  });
  await step('team privacy', async () => {
    await p2.goto(B + '/kontakte?q=Muster%20AG');
    await p2.getByText('Thomas Mustermann-Neu').first().click();
    await p2.getByText('Muster AG').first().waitFor();
    if (await p2.getByText('Geheimweg').count()) throw new Error('private street visible to anna');
    await p2.goto(B + '/kontakte?q=Geheimweg');
    if (await p2.getByText('Thomas Mustermann-Neu').count()) throw new Error('search matched private field');
  });
  console.log('ERRORS:', errors.length ? errors.join('\n') : 'none');
  await browser.close();
})();
