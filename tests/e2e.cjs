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
    await page.getByText(/^(Guten Morgen|Hallo|Guten Abend|Gute Nacht), Thomas/).first().waitFor();
  });
  await step('default theme is linovation', async () => {
    const t = await page.locator('html').getAttribute('data-theme');
    if (t !== 'linovation') throw new Error('default theme ' + t);
    const p0 = await browser.newPage();
    await p0.goto(B + '/login');
    const t0 = await p0.locator('html').getAttribute('data-theme');
    await p0.close();
    if (t0 !== 'linovation') throw new Error('login theme ' + t0);
  });
  // Neue Konten bekommen ein automatisches Einmal-Passwort (ohne Mail-Dienst wird es dem Admin gezeigt)
  let annaOnce = '';
  await step('create user', async () => {
    await page.goto(B + '/admin/nutzer');
    await page.getByRole('button', { name: 'Neuer Nutzer' }).click();
    if (await page.locator('input[name=password]').count()) throw new Error('password field still there');
    await page.fill('input[name=firstName]', 'Anna');
    await page.fill('input[name=lastName]', 'Beispiel');
    if ((await page.inputValue('input[name=username]')) !== 'annabeispiel') throw new Error('username not generated');
    await page.fill('input[name=email]', 'anna@example.com');
    await page.click('form button[type=submit]');
    await page.getByText(/Anna Beispiel wurde angelegt, aber die Mail/).waitFor();
    annaOnce = await page.getByRole('textbox', { name: 'Einmal-Passwort', exact: true }).inputValue();
    if (annaOnce.length < 12) throw new Error('no one-time password shown');
    await page.screenshot({ path: `${S}/neuer-nutzer-passwort.png` });
  });
  await step('create user without email: one-time link', async () => {
    await page.fill('input[name=firstName]', 'Jörg');
    await page.fill('input[name=lastName]', 'Müller-Weiß');
    if ((await page.inputValue('input[name=username]')) !== 'joergmuellerweiss') throw new Error('umlauts not spelled out');
    await page.click('form button[type=submit]');
    await page.getByText(/Jörg Müller-Weiß wurde angelegt\. Gib den Einmallink/).waitFor();
    const link = await page.getByRole('textbox', { name: 'Einmallink', exact: true }).inputValue();
    await page.screenshot({ path: `${S}/neuer-nutzer-link.png` });
    // Gleicher Name noch einmal: Zahl wird angehängt
    await page.fill('input[name=firstName]', 'Jörg');
    await page.fill('input[name=lastName]', 'Müller-Weiß');
    await page.click('form button[type=submit]');
    await page.getByText('Anmeldename: joergmuellerweiss2').waitFor();
    const c3 = await browser.newContext({ locale: 'de-DE' });
    const p3 = await c3.newPage();
    await p3.goto(link);
    await p3.getByText('Willkommen, Jörg!').waitFor();
    await p3.screenshot({ path: `${S}/willkommen.png` });
    await p3.fill('input[name=password]', 'joerg1234');
    await p3.fill('input[name=password2]', 'joerg1234');
    await p3.click('button[type=submit]');
    await p3.waitForURL(B + '/');
    // Abmelden löscht die Sitzung: „zuletzt aktiv“ muss trotzdem bleiben
    await p3.evaluate(() => { const f = document.createElement('form'); f.method = 'post'; f.action = '/api/abmelden'; document.body.append(f); f.submit(); });
    await p3.waitForURL('**/login');
    await page.goto(B + '/admin/nutzer');
    await page.getByPlaceholder(/Name, Benutzername/).fill('joergmuellerweiss');
    const row = page.locator('li').filter({ hasText: 'joergmuellerweiss ' }).first();
    await row.getByText(/zuletzt aktiv Heute, \d\d:\d\d/).waitFor();
    if (await page.locator('li').filter({ hasText: 'joergmuellerweiss2' }).getByText('noch nie angemeldet').count() !== 1) throw new Error('unused account should be never signed in');
    await page.screenshot({ path: `${S}/zuletzt-aktiv.png` });
    await p3.goto(link);
    await p3.getByText('Link ungültig').waitFor();
    await c3.close();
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
      // Wer anlegt, ist schon als zuständig angehakt
      if (!(await page.getByRole('checkbox', { name: /Thomas/ }).isChecked())) throw new Error('creator not preselected as assignee');
      if (t === 'Wocheneinkauf') await page.getByRole('checkbox', { name: /Thomas/ }).uncheck();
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
    // Filter bleibt nach einem Seitenwechsel erhalten (Cookie)
    await page.waitForFunction(() => document.cookie.includes('aufgaben-filter=niemand'));
    await page.goto(B + '/kontakte');
    await page.goto(B + '/aufgaben');
    await page.getByRole('link', { name: 'Wocheneinkauf' }).waitFor();
    if (await page.getByRole('link', { name: 'Auto zum TÜV' }).count()) throw new Error('filter not kept after page change');
    await page.goto(B + '/aufgaben?filter=alle');
    await page.getByRole('link', { name: 'Auto zum TÜV' }).waitFor();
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
  await step('todo table: no status column, move + resize columns', async () => {
    await page.setViewportSize({ width: 1440, height: 860 });
    await page.goto(B + '/aufgaben?filter=alle&ansicht=liste');
    const heads = () => page.locator('thead th[data-column]').evaluateAll((els) => els.filter((e) => e.offsetParent).map((e) => e.dataset.column));
    const h0 = await heads();
    if (h0.includes('status') || (await page.locator('thead').getByText('Status').count())) throw new Error('status column still there');
    if (h0.join() !== 'title,priority,due,assignee') throw new Error('default columns ' + h0.join());
    // Steuererklärung ist Thomas zugewiesen (vorbelegt), Zuständig nicht vom Fälligkeitsdatum verdeckt
    const row = page.locator('tbody tr').filter({ hasText: 'Steuererklärung abgeben' });
    const due = await row.locator('td').nth(3).boundingBox();
    const who = await row.locator('td').nth(4).getByText(/Thomas/).boundingBox();
    if (!who || due.x + due.width > who.x) throw new Error('assignee overlapped by due date');
    // Spalte „Fällig“ vor „Priorität“ ziehen, Breite ändern: bleibt nach Neuladen
    await page.locator('th[data-column=due]').dragTo(page.locator('th[data-column=priority]'), { targetPosition: { x: 4, y: 10 } });
    await page.waitForFunction(() => [...document.querySelectorAll('thead th[data-column]')].filter((e) => e.offsetParent).map((e) => e.dataset.column).join() === 'title,due,priority,assignee');
    const sep = await page.locator('th[data-column=assignee] [role=separator]').boundingBox();
    await page.mouse.move(sep.x + sep.width / 2, sep.y + 5);
    await page.mouse.down();
    await page.mouse.move(sep.x + 60, sep.y + 5, { steps: 4 });
    await page.mouse.up();
    await page.waitForTimeout(800);
    await page.reload();
    if ((await heads()).join() !== 'title,due,priority,assignee') throw new Error('order not kept');
    const w = await page.locator('th[data-column=assignee]').evaluate((e) => e.offsetWidth);
    if (w < 230) throw new Error('width not kept ' + w);
    await page.screenshot({ path: `${S}/aufgaben-spalten.png` });
    await page.getByRole('button', { name: 'Spalten zurücksetzen' }).click();
    if ((await heads()).join() !== 'title,priority,due,assignee') throw new Error('reset failed');
    await page.setViewportSize({ width: 1280, height: 860 });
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
    // Morgen 10 Uhr (Berliner Zeit), damit der Termin zu jeder Uhrzeit noch bevorsteht (Übersicht-Schritt)
    const tomorrow = new Date(Date.now() + 864e5).toLocaleDateString('sv-SE', { timeZone: 'Europe/Berlin' });
    await page.goto(B + '/kalender/neu?datum=' + tomorrow + '&zeit=10:00');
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
  await step('calendar: click event opens it in every view, empty spot selects day', async () => {
    const tomorrow = new Date(Date.now() + 864e5).toLocaleDateString('sv-SE', { timeZone: 'Europe/Berlin' });
    for (const v of ['woche', '2wochen', 'monat']) {
      await page.goto(B + '/kalender?ansicht=' + v + '&tag=' + tomorrow);
      await page.locator('[data-event-chip]:visible', { hasText: 'Zahnarzt Kontrolle' }).first().click();
      await page.waitForURL(/kalender\/c/);
      if ((await page.locator('input[name=title]').inputValue()) !== 'Zahnarzt Kontrolle') throw new Error('wrong event opened in ' + v);
    }
    // Freie Stelle im Tag: wählt nur den Tag (bisheriges Verhalten)
    await page.goto(B + '/kalender?ansicht=woche&tag=' + tomorrow);
    const cell = page.locator('[data-event-chip]:visible', { hasText: 'Zahnarzt Kontrolle' }).first().locator('xpath=ancestor::div[1]');
    const box = await cell.boundingBox();
    await page.mouse.click(box.x + box.width / 2, box.y + box.height - 8);
    await page.waitForURL(new RegExp('tag=' + tomorrow));
    if (/kalender\/c/.test(page.url())) throw new Error('empty spot opened event');
    const next = page.locator('[data-event-chip]:visible', { hasText: 'Zahnarzt Kontrolle' }).first().locator('xpath=ancestor::div[1]/following-sibling::div[1]');
    const nb = await next.boundingBox();
    await page.mouse.click(nb.x + nb.width / 2, nb.y + nb.height - 8);
    const after = new Date(Date.now() + 2 * 864e5).toLocaleDateString('sv-SE', { timeZone: 'Europe/Berlin' });
    await page.waitForURL(new RegExp('tag=' + after));
    if (!page.url().includes('ansicht=woche')) throw new Error('view lost: ' + page.url());
    // Handy: Termin antippen öffnet ihn ebenfalls
    const pm = await browser.newContext({ ...require('playwright').devices['Pixel 7'], locale: 'de-DE', timezoneId: 'Europe/Berlin', storageState: await ctx.storageState() });
    const ph = await pm.newPage();
    await ph.goto(B + '/kalender?ansicht=monat&tag=' + tomorrow);
    await ph.locator('[data-event-chip]:visible', { hasText: 'Zahnarzt Kontrolle' }).first().tap();
    await ph.waitForURL(/kalender\/c/);
    await pm.close();
  });
  await step('documents', async () => {
    fs.writeFileSync(`${S}/Rechnung-Dezember.txt`, 'Rechnung 123');
    await page.goto(B + '/dokumente');
    await page.setInputFiles('input[name=files]', [`${S}/Rechnung-Dezember.txt`, path.join(__dirname, '../public/icons/icon-512.png')]);
    await page.getByTitle('Neuen Unterordner anlegen').click();
    await page.fill('input[name=newFolder]', 'Finanzen 2026');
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
  await step('document versions: upload, history, restore', async () => {
    await page.goto(B + '/dokumente?q=rechnung');
    const href = await page.getByRole('link', { name: /Rechnung-Dezember/ }).getAttribute('href');
    const id = href.split('?')[0].split('/').pop();
    await page.goto(B + '/dokumente/' + id);
    await page.getByText('Noch keine älteren Versionen').waitFor();
    fs.writeFileSync(`${S}/neu.txt`, 'Rechnung 123 korrigiert');
    await page.getByRole('button', { name: 'Neue Version' }).click();
    await page.getByRole('dialog').locator('input[type=file]').setInputFiles(`${S}/neu.txt`);
    await page.getByRole('dialog').getByRole('button', { name: 'Als Version 2 speichern' }).click();
    await page.getByRole('dialog').waitFor({ state: 'detached' });
    await page.getByText('Version 1', { exact: true }).waitFor();
    // Name bleibt, Inhalt ist neu, alte Fassung ist herunterladbar
    await page.getByRole('heading', { name: 'Rechnung-Dezember.txt' }).waitFor();
    if ((await (await page.request.get(B + '/api/dokumente/' + id)).text()) !== 'Rechnung 123 korrigiert') throw new Error('new version content wrong');
    const old = await page.getByRole('link', { name: 'Version 1 herunterladen' }).getAttribute('href');
    if ((await (await page.request.get(B + old)).text()) !== 'Rechnung 123') throw new Error('old version content wrong');
    // Wiederherstellen legt Version 3 mit altem Inhalt an
    await page.getByRole('button', { name: 'Version 1 wiederherstellen' }).click();
    await page.getByText('Wiederhergestellt als Version 3.').waitFor();
    if ((await (await page.request.get(B + '/api/dokumente/' + id)).text()) !== 'Rechnung 123') throw new Error('restore content wrong');
    await page.getByText('Version 2', { exact: true }).waitFor();
    await page.goto(B + '/admin/protokoll?aktion=version_wiederhergestellt');
    await page.locator('main li').filter({ hasText: 'Version 1 → 3' }).first().waitFor();
  });
  await step('folder tree + zip + move', async () => {
    await page.goto(B + '/dokumente?ordner=ablage');
    await page.getByRole('link', { name: /Finanzen 2026/ }).first().click();
    await page.waitForURL(/ordner=c/);
    // Unterordner anlegen
    await page.getByRole('button', { name: 'Unterordner' }).click();
    await page.getByRole('dialog').locator('input').fill('Belege');
    await page.getByRole('dialog').getByRole('button', { name: 'Speichern' }).click();
    await page.getByRole('heading', { name: 'Belege' }).waitFor();
    // Doppelter Name auf gleicher Ebene wird abgelehnt
    await page.getByRole('link', { name: 'Finanzen 2026' }).first().click();
    await page.getByRole('button', { name: 'Unterordner' }).click();
    await page.getByRole('dialog').locator('input').fill('belege');
    await page.getByRole('dialog').getByRole('button', { name: 'Speichern' }).click();
    await page.getByText('Hier gibt es schon einen Ordner').waitFor();
    await page.keyboard.press('Escape');
    // Datei markieren und in den Unterordner verschieben
    await page.getByLabel('Rechnung-Dezember.txt auswählen').check();
    await page.getByLabel('Verschieben nach').selectOption({ label: '\u00a0\u00a0└ Belege' });
    await page.getByRole('button', { name: 'Verschieben', exact: true }).click();
    await page.getByRole('link', { name: /Belege/ }).first().waitFor();
    // ZIP des Ordners enthält die Unterordner-Struktur
    const folderId = new URL(page.url()).searchParams.get('ordner');
    const z = await page.request.get(B + '/api/dokumente/zip?ordner=' + folderId);
    const buf = await z.body();
    if (z.status() !== 200 || !buf.includes(Buffer.from('Finanzen 2026/Belege/Rechnung-Dezember.txt'))) throw new Error('zip content wrong ' + z.status());
    await page.screenshot({ path: `${S}/ordnerbaum.png` });
  });
  await step('contacts favourites + quick filter', async () => {
    await page.goto(B + '/kontakte?ansicht=favoriten');
    await page.getByText('Max Mustermann').waitFor();
    if (await page.getByText('Erika Gabler').count()) throw new Error('non-favourite in favourites');
    if (!(await page.locator('a[href="mailto:max@example.com"]').count())) throw new Error('mail button missing');
    // Alte Links mit ?ort= werden noch verstanden (als „Ort ist genau …“)
    await page.goto(B + '/kontakte?ort=Kiel');
    await page.getByText('Max Mustermann').waitFor();
    if (await page.getByText('Erika Gabler').count()) throw new Error('old ort= link not applied');
    // Filterbaukasten: Ort enthält „kie“ und Telefon beginnt mit 0170 (+49 zählt wie 0)
    await page.goto(B + '/kontakte');
    await page.getByRole('button', { name: 'Filter', exact: true }).click();
    await page.getByLabel('Feld').last().selectOption('city');
    await page.getByLabel('Vergleich').last().selectOption('enthaelt');
    await page.getByLabel('Wert').last().fill('kie');
    await page.getByRole('button', { name: 'Bedingung hinzufügen' }).click();
    await page.getByLabel('Feld').last().selectOption('phone');
    await page.getByLabel('Vergleich').last().selectOption('beginnt');
    await page.getByLabel('Wert').last().fill('0170');
    await page.getByRole('button', { name: 'Anwenden' }).click();
    await page.waitForURL(/f=phone/);
    await page.getByText('Max Mustermann').waitFor();
    if (await page.getByText('Erika Gabler').count()) throw new Error('filter not applied');
    await page.getByRole('button', { name: 'Als Schnellfilter speichern' }).click();
    await page.getByLabel('Name des Schnellfilters').fill('Kieler Handys');
    await page.getByRole('button', { name: 'Speichern', exact: true }).click();
    await page.getByRole('link', { name: 'Kieler Handys' }).waitFor();
    await page.goto(B + '/kontakte');
    await page.getByText('Erika Gabler').waitFor();
    await page.getByRole('link', { name: 'Kieler Handys' }).click();
    await page.waitForURL(/f=city/);
    await page.getByText('Max Mustermann').waitFor();
    if (await page.getByText('Erika Gabler').count()) throw new Error('quick filter not applied');
  });
  await step('calendar day view, monthly popup, minutes', async () => {
    await page.goto(B + '/kalender/neu');
    await page.fill('input[name=title]', 'Monatsrunde');
    await page.getByLabel('Wiederholung', { exact: true }).selectOption('__monatlich__');
    await page.getByRole('dialog').getByText('Am letzten Tag des Monats').click();
    await page.getByRole('dialog').getByRole('button', { name: 'Übernehmen' }).click();
    if ((await page.locator('input[name=recurrence]').inputValue()) !== 'monatlich_letzter_tag') throw new Error('monthly variant not set');
    await page.getByLabel('Kategorie').selectOption('praesenz');
    await page.check('input[name=needsMinutes]');
    await page.click('button[type=submit]');
    await page.waitForURL(/kalender\?tag=/);
    const day = new URL(page.url()).searchParams.get('tag');
    await page.goto(B + '/kalender?ansicht=tag&tag=' + day);
    await page.getByRole('link', { name: /Monatsrunde/ }).first().click();
    await page.waitForURL(/kalender\/c/);
    await page.getByText('Organisator').first().waitFor();
    await page.getByRole('button', { name: 'Protokoll anlegen' }).click();
    await page.waitForURL(/dokumente\/c.*bearbeiten/);
    const text = await page.locator('textarea[name=content]').inputValue();
    if (!text.includes('# Protokoll: Monatsrunde') || !text.includes('## Tagesordnung')) throw new Error('minutes template wrong');
    await page.locator('textarea[name=content]').fill(text + '\nBeschluss: alles gut\n');
    await page.getByRole('button', { name: 'Speichern' }).click();
    await page.getByText('Gespeichert.').waitFor();
    await page.getByRole('link', { name: 'Zurück' }).click();
    await page.waitForURL(/kalender\/c/);
    await page.getByRole('link', { name: 'Protokoll öffnen' }).waitFor();
    // Protokoll liegt unter „Für alle“
    await page.goto(B + '/dokumente?ordner=fueralle');
    await page.locator('main').getByText(/Protokoll Monatsrunde/).first().waitFor();
    await page.goto(B + '/auswertungen?termine=oeffentlich');
    await page.getByRole('link', { name: /Öffentlich/ }).waitFor();
  });
  await step('dashboard', async () => {
    await page.goto(B + '/');
    await page.getByText('Zahnarzt Kontrolle').first().waitFor();
    await page.screenshot({ path: `${S}/dashboard.png`, fullPage: true });
  });
  await step('custom report + save + csv', async () => {
    await page.goto(B + '/auswertungen?ansicht=eigene&q=aufgaben&wer=alle&zeit=alle&status=offen,inarbeit&nach=person&als=tabelle');
    await page.getByRole('heading', { name: 'Aufgaben nach zuständiger Person' }).waitFor();
    await page.getByText('Status: Offen, In Arbeit').waitFor();
    await page.getByRole('button', { name: 'Auswertung speichern' }).click();
    await page.getByLabel('Name der Auswertung').fill('Offen je Person');
    await page.getByRole('button', { name: 'Speichern', exact: true }).click();
    await page.getByRole('link', { name: 'Offen je Person' }).waitFor();
    const [dl] = await Promise.all([page.waitForEvent('download'), page.locator('main').getByRole('button', { name: 'CSV' }).first().click()]);
    const csv = fs.readFileSync(await dl.path(), 'utf8');
    if (!csv.startsWith('\uFEFFZuständige Person;Anzahl;Anteil')) throw new Error('csv head: ' + csv.slice(0, 60));
  });
  await step('dashboard custom report widget', async () => {
    await page.goto(B + '/');
    await page.getByRole('button', { name: 'Anpassen' }).click();
    await page.getByRole('dialog').getByRole('checkbox', { name: 'Offen je Person' }).check();
    await page.getByRole('dialog').getByRole('button', { name: 'Speichern' }).click();
    const sec = page.locator('section[data-widget^="bericht:"]');
    await sec.getByRole('heading', { name: 'Offen je Person' }).waitFor();
    await page.getByRole('button', { name: 'Anordnen' }).click();
    await sec.getByRole('radio', { name: 'K', exact: true }).click();
    await page.waitForFunction(() => document.querySelector('section[data-widget^="bericht:"]')?.className.includes('lg:col-span-2'));
    await page.getByRole('button', { name: 'Fertig' }).click();
    await page.reload();
    if (!(await sec.getAttribute('class')).includes('lg:col-span-2')) throw new Error('report widget size not saved');
  });
  await step('dashboard reset layout', async () => {
    await page.goto(B + '/');
    await page.getByRole('button', { name: 'Anordnen' }).click();
    await page.getByRole('button', { name: 'Zurücksetzen' }).click();
    await page.waitForFunction(() => document.querySelector('section[data-widget^="bericht:"]')?.className.includes('lg:col-span-3'));
    await page.getByRole('button', { name: 'Fertig' }).click();
    await page.reload();
    const keys = await page.locator('section[data-widget]').evaluateAll((els) => els.map((e) => e.dataset.widget));
    if (keys.slice(0, 6).join(',') !== 'tag,schnell,zahlen,wetter,termine,aufgaben') throw new Error('default order: ' + keys.join(','));
    const span = async (k) => page.locator(`section[data-widget="${k}"]`).getAttribute('class');
    if (!(await span('tag')).includes('lg:col-span-6') || !(await span('zahlen')).includes('lg:col-span-3')) throw new Error('default sizes');
    if (!keys[keys.length - 1].startsWith('bericht:')) throw new Error('report widget should be last: ' + keys.join(','));
    if (await page.getByRole('button', { name: 'Zurücksetzen' }).count()) throw new Error('reset shown outside arrange mode');
  });
  await step('user management quick filter', async () => {
    await page.goto(B + '/admin/nutzer');
    await page.getByRole('button', { name: /^Nutzer\s*\d/ }).click();
    await page.locator('main').getByText('Anna Beispiel').waitFor();
    if (await page.locator('main li').filter({ hasText: 'Du' }).count()) throw new Error('admin shown under "Nutzer"');
    await page.getByRole('button', { name: /^Alle\s*\d/ }).click();
    await page.getByPlaceholder('Name, Benutzername, E-Mail, Firma …').fill('anna');
    if ((await page.locator('main ul > li').count()) !== 1) throw new Error('search should leave one user');
    if (!page.url().includes('q=anna')) throw new Error('search not in address');
    await page.goto(B + '/admin/nutzer?filter=admin');
    await page.locator('main').getByText('Thomas Muster').first().waitFor();
    if (await page.locator('main').getByText('Anna Beispiel').count()) throw new Error('filter from address ignored');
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
    await p2.fill('input[name=password]', annaOnce);
    await p2.click('button[type=submit]');
    // Einmal-Passwort: erst ein eigenes Passwort wählen
    await p2.waitForURL('**/passwort-aendern');
    await p2.fill('input[name=currentPassword]', annaOnce);
    await p2.fill('input[name=password]', 'anna1234');
    await p2.fill('input[name=password2]', 'anna1234');
    await p2.click('button[type=submit]');
    await p2.waitForURL(B + '/');
    await p2.screenshot({ path: `${S}/mobil-dashboard.png` });
    // Normale Nutzer haben unter „Anpassen“ keine Wahl „Nur ich / Alles“
    await p2.getByRole('button', { name: 'Anpassen' }).click();
    await p2.getByRole('dialog').waitFor();
    if (await p2.getByRole('radio', { name: /^Alles/ }).count()) throw new Error('scope choice shown to normal user');
    await p2.keyboard.press('Escape');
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
  await step('clean up account (preview, backup, delete)', async () => {
    await page.goto(B + '/admin/nutzer');
    await page.locator('a[href^="/admin/nutzer/bereinigen?ids="]').first().click();
    await page.getByText('Alle Einträge von Anna Beispiel').waitFor();
    const [dl] = await Promise.all([page.waitForEvent('download'), page.getByText('Sicherung herunterladen').click()]);
    const backup = JSON.parse(fs.readFileSync(await dl.path(), 'utf8'));
    if (backup.users?.[0]?.name !== 'Anna Beispiel') throw new Error('backup without anna');
    await page.locator('input[name=backup]').check();
    await page.getByRole('button', { name: 'Angehakte Einträge löschen' }).click();
    await page.getByText(/Erledigt: 1 Konten/).waitFor();
    await page.goto(B + '/admin/protokoll?q=Beispiel');
    const left = await page.locator('main li').filter({ hasText: 'Beispiel' }).count();
    if (left) throw new Error(left + ' log entries about anna left');
  });
  await step('activity log: delete selected and all matches', async () => {
    await page.goto(B + '/admin/protokoll?bereich=dokumente');
    const before = await page.locator('main li').count();
    if (before < 2) throw new Error('expected document entries, got ' + before);
    if (await page.locator('main li input[name=id]').first().isVisible()) throw new Error('checkboxes visible without delete mode');
    if (await page.getByRole('button', { name: 'Markierte löschen' }).count()) throw new Error('delete button without delete mode');
    await page.getByRole('button', { name: 'Löschmodus' }).click();
    await page.locator('main li input[name=id]').first().check();
    await page.getByRole('button', { name: 'Markierte löschen' }).click();
    await page.getByText('1 Protokolleinträge gelöscht.').waitFor();
    if ((await page.locator('main li').count()) !== before - 1) throw new Error('selected entry not deleted');
    await page.getByRole('button', { name: /^Alle \d+ Treffer löschen$/ }).click();
    await page.getByText('Keine Einträge').waitFor();
    await page.goto(B + '/admin/protokoll');
    await page.locator('main li').getByText('Protokolleinträge gelöscht').first().waitFor();
  });
  // Ein zweiter Admin sieht unter „Meine Aufgaben“/„Dein Tag“ keine fremden Aufgaben und hat eigene Favoriten
  await step('second admin: own tasks and favourites only', async () => {
    await page.goto(B + '/');
    const mine = ['Steuererklärung abgeben', 'Wocheneinkauf', 'Auto zum TÜV'];
    let thomasHas = 0;
    for (const t of mine) thomasHas += await page.getByRole('link', { name: t }).count();
    if (!thomasHas) throw new Error('thomas sees none of his tasks on the dashboard');
    await page.goto(B + '/admin/nutzer');
    await page.getByRole('button', { name: 'Neuer Nutzer' }).click();
    await page.fill('input[name=firstName]', 'Klara');
    await page.fill('input[name=lastName]', 'Kontrolle');
    await page.fill('input[name=email]', 'klara@example.com');
    await page.selectOption('form select[name=role]', 'admin');
    await page.click('form button[type=submit]');
    await page.getByText(/Klara Kontrolle wurde angelegt, aber die Mail/).waitFor();
    const once = await page.getByRole('textbox', { name: 'Einmal-Passwort', exact: true }).inputValue();
    const c4 = await browser.newContext({ locale: 'de-DE', timezoneId: 'Europe/Berlin' });
    const p4 = await c4.newPage();
    globalThis.cur = p4;
    await p4.goto(B + '/login');
    await p4.fill('input[name=login]', 'klara@example.com');
    await p4.fill('input[name=password]', once);
    await p4.click('button[type=submit]');
    await p4.waitForURL('**/passwort-aendern');
    await p4.fill('input[name=currentPassword]', once);
    await p4.fill('input[name=password]', 'klara1234');
    await p4.fill('input[name=password2]', 'klara1234');
    await p4.click('button[type=submit]');
    await p4.waitForURL(B + '/');
    await p4.getByText('Dein Tag', { exact: true }).first().waitFor();
    for (const t of mine) if (await p4.getByRole('link', { name: t }).count()) throw new Error('foreign task on new admin dashboard: ' + t);
    if (await p4.getByText(/Aufgaben? (ist|sind) überfällig/).count()) throw new Error('foreign overdue tasks in "Dein Tag"');
    if (await p4.getByText(/musst \d+ Aufgabe/).count()) throw new Error('foreign due tasks in "Dein Tag"');
    // Termine: Klara sieht Thomas' private Termine nicht auf der Übersicht (im Kalender als Admin schon)
    if (await p4.getByRole('link', { name: /Zahnarzt Kontrolle/ }).count()) throw new Error('foreign private event on new admin dashboard');
    await page.goto(B + '/');
    await page.getByRole('link', { name: /Zahnarzt Kontrolle/ }).first().waitFor();
    // „Anpassen“ › „Nur ich / Alles“: „Alles“ zeigt Thomas' Aufgaben unter „Alle Aufgaben“, Kacheln zählen mit
    const openTile = () => p4.getByRole('link', { name: /Offene Aufgaben/ }).locator('p').innerText();
    const mineOpen = Number(await openTile());
    const chooseScope = async (pg, name) => {
      await pg.getByRole('button', { name: 'Anpassen' }).click();
      await pg.getByRole('radio', { name: new RegExp('^' + name) }).check();
      await pg.getByRole('dialog').getByRole('button', { name: 'Speichern' }).click();
    };
    await chooseScope(p4, 'Alles');
    await p4.getByRole('heading', { name: 'Alle Aufgaben' }).waitFor();
    await p4.waitForFunction(() => document.body.innerText.includes('Steuererklärung abgeben') || document.body.innerText.includes('Auto zum TÜV'));
    const allOpen = Number(await openTile());
    if (!(allOpen > mineOpen)) throw new Error(`open tile did not grow with "Alles": ${mineOpen} -> ${allOpen}`);
    await p4.screenshot({ path: `${S}/admin-alles.png`, fullPage: true });
    await p4.goto(B + '/');
    await p4.getByRole('heading', { name: 'Alle Aufgaben' }).waitFor();
    await chooseScope(p4, 'Nur ich');
    await p4.getByRole('heading', { name: 'Meine Aufgaben' }).waitFor();
    // Kachel führt zu „Nur meine“ unter Aufgaben mit derselben Zahl
    await p4.getByRole('link', { name: /Offene Aufgaben/ }).click();
    await p4.waitForURL(/fuer=mich/);
    await p4.getByRole('link', { name: /Nur meine/ }).waitFor();
    await page.getByRole('button', { name: 'Anpassen' }).click();
    if (!(await page.getByRole('radio', { name: /^Alles/ }).count())) throw new Error('admin thomas has no scope choice');
    await page.keyboard.press('Escape');
    // Favoriten: Thomas' Favorit Max ist für Klara keiner, eigener Stern ändert Thomas' Favoriten nicht
    await p4.goto(B + '/kontakte');
    await p4.getByText('Max Mustermann').first().waitFor();
    await p4.goto(B + '/kontakte?ansicht=favoriten');
    if (await p4.getByText('Max Mustermann').count()) throw new Error('thomas favourite shown to new admin');
    await p4.goto(B + '/kontakte?q=Mustermann');
    await p4.getByRole('link', { name: /Max Mustermann/ }).first().click();
    await p4.waitForURL(/kontakte\/c/);
    await p4.getByRole('button', { name: 'Als Favorit' }).click();
    await p4.getByRole('button', { name: 'Favorit', exact: true }).waitFor();
    await p4.getByRole('button', { name: 'Favorit', exact: true }).click();
    await p4.getByRole('button', { name: 'Als Favorit' }).waitFor();
    await p4.goto(B + '/kontakte?ansicht=favoriten');
    if (await p4.getByText('Max Mustermann').count()) throw new Error('favourite not removed');
    await page.goto(B + '/kontakte?ansicht=favoriten');
    await page.getByText('Max Mustermann').waitFor();
    globalThis.cur = page;
    await c4.close();
  });
  await step('owner account protected from other admins', async () => {
    await page.goto(B + '/admin/nutzer');
    await page.getByText('Du bist Eigentümer').waitFor();
    const thomasId = (await (await page.request.get(B + '/api/v1/ich')).json()).data.id;
    const c5 = await browser.newContext({ locale: 'de-DE', timezoneId: 'Europe/Berlin' });
    const p5 = await c5.newPage();
    globalThis.cur = p5;
    await p5.goto(B + '/login');
    await p5.fill('input[name=login]', 'klara@example.com');
    await p5.fill('input[name=password]', 'klara1234');
    await p5.click('button[type=submit]');
    await p5.waitForURL(B + '/');
    await p5.goto(B + '/admin/nutzer');
    await p5.getByText('Geschützt', { exact: true }).waitFor();
    if (await p5.getByText('Du bist Eigentümer').count()) throw new Error('klara sees owner card');
    await p5.screenshot({ path: `${S}/klara-nutzerverwaltung.png`, fullPage: true });
    await p5.goto(B + '/admin/nutzer/' + thomasId);
    await p5.getByText('Das Eigentümer-Konto ist geschützt. Nur der Eigentümer selbst kann es ändern.').waitFor();
    if (await p5.locator('input[name=firstName]').count()) throw new Error('owner profile editable');
    // Direkte Aufrufe der Admin-Schnittstelle werden abgewiesen
    const H = { origin: B };
    for (const [path, data] of [
      ['ban-user', { userId: thomasId }],
      ['set-role', { userId: thomasId, role: 'user' }],
      ['set-user-password', { userId: thomasId, newPassword: 'gehackt123' }],
      ['remove-user', { userId: thomasId }],
      ['revoke-user-sessions', { userId: thomasId }],
      ['impersonate-user', { userId: thomasId }],
      ['update-user', { userId: thomasId, data: { name: 'Gehackt' } }],
    ]) {
      const r = await p5.request.post(B + '/api/auth/admin/' + path, { data, headers: H });
      if (r.status() !== 403) throw new Error(path + ' returned ' + r.status());
    }
    // Bereinigen bietet den Eigentümer nicht an und löscht ihn auch per Link nicht
    await p5.goto(B + '/admin/nutzer/bereinigen');
    if (await p5.getByText('Thomas Muster').count()) throw new Error('owner offered in clean up');
    await p5.goto(B + '/admin/nutzer/bereinigen?ids=' + thomasId);
    if (await p5.getByText('Thomas Muster').count()) throw new Error('owner in clean up preview');
    // Thomas ist weiter da und angemeldet, Versuche stehen im Protokoll
    await page.goto(B + '/admin/protokoll?q=Eigentümer');
    await page.locator('main li').getByText('Aktion verweigert').first().waitFor();
    if ((await page.getByText(/Thomas Muster\S*: (Sperren|Rolle ändern|Löschen)/).count()) < 3) throw new Error('denied attempts not logged');
    await page.screenshot({ path: `${S}/protokoll-verweigert.png` });
    // Übergabe: falsches Passwort, dann an Klara und zurück
    await page.goto(B + '/admin/nutzer');
    await page.getByRole('button', { name: 'Eigentümer-Rolle übergeben' }).click();
    await page.selectOption('select[name=userId]', { label: 'Klara Kontrolle' });
    await page.fill('input[name=password][type=password]', 'falsch123');
    await page.getByRole('button', { name: 'Übergeben' }).click();
    await page.getByText('Das Passwort stimmt nicht.').waitFor();
    await page.screenshot({ path: `${S}/uebergabe.png` });
    await page.fill('input[name=password][type=password]', 'geheim123');
    await page.getByRole('button', { name: 'Übergeben' }).click();
    await page.getByText('Die Eigentümer-Rolle ist übergeben. Du bist jetzt Admin.').waitFor();
    await page.getByText('Geschützt', { exact: true }).waitFor();
    await p5.goto(B + '/admin/nutzer');
    await p5.getByText('Du bist Eigentümer').waitFor();
    await p5.getByRole('button', { name: 'Eigentümer-Rolle übergeben' }).click();
    await p5.selectOption('select[name=userId]', { label: 'Thomas Mustermann-Neu' });
    await p5.fill('input[name=password][type=password]', 'klara1234');
    await p5.getByRole('button', { name: 'Übergeben' }).click();
    await p5.getByText('Die Eigentümer-Rolle ist übergeben. Du bist jetzt Admin.').waitFor();
    await page.goto(B + '/admin/nutzer');
    await page.getByText('Du bist Eigentümer').waitFor();
    globalThis.cur = page;
    await c5.close();
  });
  await step('change email (own with password, admin for others)', async () => {
    await page.goto(B + '/einstellungen?bereich=konto');
    const card = page.locator('#email');
    await card.locator('input[name=email]').fill('thomas@example.com');
    await card.locator('input[name=password]').fill('falsch123');
    await card.getByRole('button', { name: 'E-Mail ändern' }).click();
    await card.getByText('Das aktuelle Passwort ist falsch.').waitFor();
    await card.locator('input[name=password]').fill('geheim123');
    await card.getByRole('button', { name: 'E-Mail ändern' }).click();
    await card.getByText('E-Mail geändert. Melde dich ab jetzt mit thomas@example.com an.').waitFor();
    await page.screenshot({ path: `${S}/email-aendern.png` });
    const c6 = await browser.newContext({ locale: 'de-DE', timezoneId: 'Europe/Berlin' });
    const p6 = await c6.newPage();
    await p6.goto(B + '/login');
    await p6.fill('input[name=login]', 'thomas@example.com');
    await p6.fill('input[name=password]', 'geheim123');
    await p6.click('button[type=submit]');
    await p6.waitForURL(B + '/');
    await c6.close();
    // Eigene Zeile hat „Profil und Rechte“, Admin ändert E-Mail eines anderen
    await page.goto(B + '/admin/nutzer');
    await page.getByRole('link', { name: 'Profil und Rechte' }).first().waitFor();
    await page.getByPlaceholder(/Name, Benutzername/).fill('klara');
    await page.getByRole('link', { name: 'Profil und Rechte' }).click();
    await page.waitForURL(/admin\/nutzer\/.+/);
    await page.locator('input[name=email][type=email]').last().fill('thomas@example.com');
    await page.getByRole('button', { name: 'E-Mail ändern' }).click();
    await page.getByText('Diese E-Mail-Adresse ist bereits vergeben.').waitFor();
    await page.locator('input[name=email][type=email]').last().fill('klara2@example.com');
    await page.getByRole('button', { name: 'E-Mail ändern' }).click();
    await page.getByText('E-Mail geändert.', { exact: true }).waitFor();
  });
  await step('deleted list: purge permanently', async () => {
    await page.goto(B + '/aufgaben');
    await page.getByPlaceholder('Neue Liste').fill('Wegwerfliste');
    const before = page.url();
    await page.getByRole('button', { name: 'Liste anlegen' }).click();
    await page.waitForURL((u) => u.href !== before && /liste=/.test(u.href));
    await page.getByRole('button', { name: 'Liste löschen' }).click();
    await page.waitForURL(/geloescht=/);
    await page.goto(B + '/aufgaben');
    await page.locator('summary', { hasText: 'Gelöschte Listen' }).click();
    await page.getByRole('button', { name: '„Wegwerfliste“ wiederherstellen' }).waitFor();
    await page.screenshot({ path: `${S}/papierkorb.png` });
    await page.getByRole('button', { name: '„Wegwerfliste“ endgültig löschen' }).click();
    await page.getByRole('button', { name: '„Wegwerfliste“ endgültig löschen' }).waitFor({ state: 'detached' });
    if (await page.getByRole('button', { name: '„Wegwerfliste“ wiederherstellen' }).count()) throw new Error('list still in trash');
    await page.goto(B + '/admin/protokoll');
    await page.getByText('Liste „Wegwerfliste“ endgültig gelöscht').first().waitFor();
  });
  await step('contacts: badge gap + full-width detail', async () => {
    await page.goto(B + '/kontakte');
    const li = page.locator('li', { has: page.getByText('(du)') }).first();
    const badge = li.getByText('Team', { exact: true });
    const lb = await li.boundingBox(), bb = await badge.boundingBox();
    if (lb.x + lb.width - (bb.x + bb.width) < 8) throw new Error('team badge touches edge');
    await page.getByText('Max Mustermann').click();
    await page.waitForURL(/kontakte\/c/);
    const main = await page.locator('main').boundingBox();
    const card = await page.locator('main .p-5').first().boundingBox();
    if (card.width < main.width - 100) throw new Error('contact detail narrower than page: ' + card.width + ' / ' + main.width);
  });
  await step('calendar english: consistent case', async () => {
    const c7 = await browser.newContext({ locale: 'en-GB', timezoneId: 'Europe/Berlin' });
    await c7.addCookies([{ name: 'lang', value: 'en', url: B }]);
    const p7 = await c7.newPage();
    await p7.goto(B + '/login');
    await p7.fill('input[name=login]', 'thomas@example.com');
    await p7.fill('input[name=password]', 'geheim123');
    await p7.click('button[type=submit]');
    await p7.waitForURL(B + '/');
    // Sprache über den Umschalter oben (gilt auch fürs Konto)
    await p7.getByRole('radio', { name: 'EN', exact: true }).click();
    await p7.waitForFunction(() => document.documentElement.lang === 'en');
    await p7.goto(B + '/kalender');
    const nav = p7.getByRole('navigation', { name: /View|Ansicht/ });
    const tabs = (await nav.getByRole('link').allInnerTexts()).map((t) => t.trim());
    if (tabs.join('|') !== 'Day|Week|2 weeks|Month') throw new Error('view tabs: ' + tabs.join('|'));
    globalThis.cur = p7;
    // Englische Daten: Monat vor Tag mit Ordinalzahl („Monday, December 7th, 2026“)
    await p7.goto(B + '/kalender?ansicht=tag&tag=2026-12-07');
    await p7.getByText('Monday, December 7th, 2026').first().waitFor();
    await p7.goto(B + '/kalender?monat=2026-12&tag=2026-12-22');
    await p7.getByText('Tue, Dec 22nd').first().waitFor();
    if (await p7.getByText(/\b\d{1,2} Dec/).count()) throw new Error('day before month in english');
    await p7.screenshot({ path: `${S}/kalender-englisch.png` });
    await p7.goto(B + '/admin/protokoll?aktion=anmeldung');
    await p7.getByRole('combobox', { name: 'Action' }).waitFor();
    if (!(await p7.getByRole('option', { name: 'Signed in' }).count())) throw new Error('english action options missing');
    globalThis.cur = null;
    await c7.close();
  });
  await step('activity log: filter by action', async () => {
    await page.goto(B + '/admin/protokoll');
    await page.getByRole('combobox', { name: 'Aktion' }).selectOption('anmeldung');
    await page.getByRole('button', { name: 'Filtern' }).click();
    await page.waitForURL(/aktion=anmeldung&/);
    const badges = await page.locator('main li').evaluateAll((els) => els.map((e) => e.textContent));
    if (!badges.length) throw new Error('no sign-ins listed');
    if (badges.some((t) => !t.includes('angemeldet'))) throw new Error('other actions in filter');
    await page.screenshot({ path: `${S}/protokoll-aktion.png` });
    // Klick auf ein Aktions-Schild filtert direkt
    await page.goto(B + '/admin/protokoll');
    await page.locator('main li a[title="Nur diese Aktion zeigen"]', { hasText: /^angelegt$/ }).first().click();
    await page.waitForURL(/aktion=angelegt/);
    if ((await page.getByRole('combobox', { name: 'Aktion' }).inputValue()) !== 'angelegt') throw new Error('select not preset');
  });
  console.log('ERRORS:', errors.length ? errors.join('\n') : 'none');
  await browser.close();
})();
