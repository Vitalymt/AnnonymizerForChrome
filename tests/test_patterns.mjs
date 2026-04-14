/**
 * Тесты паттернов анонимизации PII.
 * Запуск: node --experimental-vm-modules tests/test_patterns.mjs
 */
import { PATTERNS } from '../src/patterns.js';

function genMarker(type, idx) { return `[PII_${type}_${idx}]`; }

function anonymize(text, customNames = [], enabledTypes = null) {
  let meta = [], replacements = [];
  const patterns = enabledTypes?.length ? PATTERNS.filter(p => enabledTypes.includes(p.type)) : PATTERNS;

  customNames.forEach((phrase, i) => {
    const p = String(phrase).trim();
    if (!p) return;
    const esc = p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const re = new RegExp(esc, 'gi');
    let match; re.lastIndex = 0;
    while ((match = re.exec(text)) !== null) {
      const si = match.index, mt = match[0];
      if (!replacements.some(r => si < r.end && si + mt.length > r.start))
        replacements.push({ start: si, end: si + mt.length, original: mt, marker: genMarker('CUSTOM', i + 1), entityType: 'CUSTOM' });
    }
  });

  patterns.forEach(({ type, regex }) => {
    let idx = 1, match; regex.lastIndex = 0;
    while ((match = regex.exec(text)) !== null) {
      let mt = match[0], si = match.index;
      if (match[1] !== undefined && (match[1] === '' || /^[\s\n\r\t.,;!?(]/.test(match[1]))) {
        mt = match[0].substring(match[1].length); si = match.index + match[1].length;
      }
      if (!replacements.some(r => si < r.end && si + mt.length > r.start))
        replacements.push({ start: si, end: si + mt.length, original: mt, marker: genMarker(type, idx++), entityType: type });
    }
  });

  replacements.sort((a, b) => a.start - b.start);
  const parts = []; let cursor = 0;
  replacements.forEach(({ start, end, marker, original, entityType }) => {
    parts.push(text.slice(cursor, start), marker); cursor = end;
    meta.push({ marker, original, entityType });
  });
  parts.push(text.slice(cursor));
  return { result: parts.join(''), meta };
}

function deanonymize(text, meta) {
  let r = text;
  meta.forEach(({ marker, original }) => {
    r = r.replace(new RegExp(marker.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'g'), original);
  });
  return r;
}

let pass = 0, fail = 0;
function test(name, input, checks, customNames = []) {
  const { result, meta } = anonymize(input, customNames);
  let allPass = true; const errors = [];
  for (const [k, v] of Object.entries(checks)) {
    if (k === 'contains') { for (const s of v) if (!result.includes(s)) { allPass=false; errors.push(`MISSING "${s}"`); } }
    else if (k === 'notContains') { for (const s of v) if (result.includes(s)) { allPass=false; errors.push(`SHOULD NOT contain "${s}"`); } }
    else if (k === 'replacedCount') { if (meta.length !== v) { allPass=false; errors.push(`Expected ${v} replacements, got ${meta.length} (${JSON.stringify(meta.map(m=>m.original))})`); } }
    else if (k === 'minReplacements') { if (meta.length < v) { allPass=false; errors.push(`Expected >=${v}, got ${meta.length}`); } }
    else if (k === 'roundtrip') { if (v && deanonymize(result, meta) !== input) { allPass=false; errors.push('ROUNDTRIP FAILED'); } }
    else if (k === 'hasType') { for (const t of v) if (!meta.some(m => m.entityType === t)) { allPass=false; errors.push(`Missing type: ${t}`); } }
  }
  if (allPass) { console.log(`  ✅ ${name}`); pass++; }
  else {
    console.log(`  ❌ ${name}`);
    console.log(`     Input:  ${input.substring(0, 120)}`);
    console.log(`     Result: ${result.substring(0, 120)}`);
    console.log(`     Meta:   ${JSON.stringify(meta.map(m => ({ t: m.entityType, o: m.original })))}`);
    console.log(`     Errors: ${errors.join(', ')}`);
    fail++;
  }
}

// ===== PHONE =====
console.log('\n=== PHONE ===');
test('Phone +7 spaces', '+7 999 123-45-67', { hasType: ['PHONE'], roundtrip: true });
test('Phone 8 with parens', '8 (495) 123-45-67', { hasType: ['PHONE'] });
test('Phone +7 parens', '+7(916)123-45-67', { hasType: ['PHONE'] });
test('Phone 8 dashes', '8-999-123-45-67', { hasType: ['PHONE'] });
test('Phone no separators', '89991234567', { hasType: ['PHONE'] });
test('Phone in text', 'Звоните: +7(916)123-45-67 или пишите.', { hasType: ['PHONE'] });

// ===== EMAIL =====
console.log('\n=== EMAIL ===');
test('Email basic', 'Почта: user@example.com', { hasType: ['EMAIL'] });
test('Email complex', 'john.doe+tag@company.co.uk', { hasType: ['EMAIL'] });

// ===== FIO — обычный регистр =====
console.log('\n=== FIO (обычный регистр) ===');
test('FIO 3-слова ович', 'Иванов Иван Иванович подписал.', { hasType: ['FIO'] });
test('FIO 3-слова овна', 'Петрова Мария Петровна явилась.', { hasType: ['FIO'] });
test('FIO 2-слова -ов', 'Иванов Алексей пришёл на работу.', { hasType: ['FIO'] });
test('FIO 2-слова -ский', 'Высоцкий Владимир выступил.', { hasType: ['FIO'] });
test('FIO 2-слова -ова', 'Сидорова Анна написала.', { hasType: ['FIO'] });
test('FIO после директора', 'Директор: Иванов Михаил подписал.', { hasType: ['FIO'] });
test('FIO инициалы Фамилия И.О.', 'Иванов И.И. пришёл.', { hasType: ['INITIALS'] });
test('FIO инициалы И.О. Фамилия', 'И.И. Петров подписал.', { hasType: ['INITIALS'] });
test('FIO одно слово — не ловится', 'Александр пришёл.', { notContains: ['[PII_FIO'] });

// ===== FIO — ALL CAPS =====
console.log('\n=== FIO (ALL CAPS) ===');
test('FIO ALL CAPS трёхсловное', 'МИТРОФАНОВ ВИТАЛИЙ АЛЕКСЕЕВИЧ подписал.', { hasType: ['FIO'] });
test('FIO ALL CAPS после ФИО:', 'ФИО: МИТРОФАНОВ ВИТАЛИЙ АЛЕКСЕЕВИЧ (ИП)', { hasType: ['FIO'] });
test('FIO ALL CAPS двухсловное', 'ИВАНОВ АЛЕКСЕЙ пришёл.', { hasType: ['FIO'] });
test('Реальный пример — ФИО + ИНН без PHONE',
  'ФИО: МИТРОФАНОВ ВИТАЛИЙ АЛЕКСЕЕВИЧ (ИП), ИНН:781302480404',
  { hasType: ['FIO', 'INN_FL'], notContains: ['[PII_PHONE'] }
);

// ===== ИНН/КПП/ОГРН =====
console.log('\n=== ИНН/КПП/ОГРН ===');
test('ИНН юр.л. 10 цифр', 'ИНН 7707083893', { hasType: ['INN_UL'] });
test('ИНН физ.л. 12 цифр', 'ИНН 770708389345', { hasType: ['INN_FL'] });
test('ИНН без пробела — не съедается PHONE', 'ИНН:781302480404', { hasType: ['INN_FL'], notContains: ['[PII_PHONE'] });
test('КПП', 'КПП 770701001', { hasType: ['KPP'] });
test('ОГРН 13 цифр', 'ОГРН 1027700132195', { hasType: ['OGRN'] });
test('ОГРНИП 15 цифр', 'ОГРНИП 304770000190377', { hasType: ['OGRNIP'] });
test('СНИЛС с дефисами', 'СНИЛС 112-233-445-95', { hasType: ['SNILS'] });
test('СНИЛС с пробелами', 'СНИЛС: 112 233 445 95', { hasType: ['SNILS'] });

// ===== БАНК =====
console.log('\n=== БАНК ===');
test('Банк.счёт р/с', 'р/с 40702810538000000001', { hasType: ['BANK_ACCOUNT'] });
test('Банк.счёт с меткой счёт', 'Счёт: 40702810538000000001', { hasType: ['BANK_ACCOUNT'] });
test('КБК 20 цифр БЕЗ метки — не ловится', 'назначение 18210501011011000110;ст. 78', { notContains: ['[PII_BANK_ACCOUNT'] });
test('БИК 9 цифр', 'БИК 044525225', { hasType: ['BIK'] });
test('Корр.счёт с к/с', 'к/с 30101810400000000225', { hasType: ['CORR_ACCOUNT'] });
test('Корр.счёт с корр.', 'корр.счет 30101810400000000225', { hasType: ['CORR_ACCOUNT'] });

// ===== КОМПАНИИ =====
console.log('\n=== КОМПАНИИ ===');
test('ООО в ёлочках', 'ООО «Ромашка»', { hasType: ['COMPANY'] });
test('АО в ёлочках', 'АО «ТестБанк»', { hasType: ['COMPANY'] });
test('ПАО', 'ПАО «Сбербанк»', { hasType: ['COMPANY'] });
test('ИП + ФИО → COMPANY', 'ИП Иванов Алексей Сергеевич', { hasType: ['COMPANY'], notContains: ['[PII_FIO'] });
test('Компания в ёлочках без формы', '«Технологии будущего» заключила договор.', { hasType: ['COMPANY'] });

// ===== ПАСПОРТ =====
console.log('\n=== ПАСПОРТ ===');
test('Серия паспорта', 'серия 45 08', { hasType: ['PASSPORT_SERIES'] });
test('Серия в тексте', 'Паспорт серия 45 08 номер 123456', { hasType: ['PASSPORT_SERIES', 'PASSPORT_NUMBER'] });
test('Только номер', 'номер 123456', { hasType: ['PASSPORT_NUMBER'] });

// ===== ДАТЫ =====
console.log('\n=== ДАТЫ ===');
test('Дата рождения', '01.01.1990', { hasType: ['BIRTHDATE'] });
test('Дата в тексте', 'Дата рождения: 15.03.1985 г.р.', { hasType: ['BIRTHDATE'] });

// ===== АДРЕСА =====
console.log('\n=== АДРЕСА ===');
test('Адрес ул+дом+кв', 'г. Москва, ул. Ленина, д. 1, кв. 5', { hasType: ['ADDRESS'] });
test('Адрес с индексом', '125009, г. Москва, ул. Тверская, д. 14, офис 301', { hasType: ['ADDRESS'] });

// ===== ДОГОВОР/ПОЛИС/АВТО =====
console.log('\n=== ДОГОВОР/ПОЛИС/АВТО ===');
test('Договор №', 'договор № 123/2024-А', { hasType: ['CONTRACT_NUMBER'] });
test('Полис ОМС', 'полис ОМС 1234567890123456', { hasType: ['POLICY_NUMBER'] });
test('Гос.номер авто А123ВВ77', 'А123ВВ77', { hasType: ['CAR_NUMBER'] });
test('Гос.номер авто А 123 ВВ 777', 'А 123 ВВ 777', { hasType: ['CAR_NUMBER'] });

// ===== ЗАКАЗЧИК/ИСПОЛНИТЕЛЬ =====
console.log('\n=== ЗАКАЗЧИК/ИСПОЛНИТЕЛЬ ===');
test('Заказчик вся строка', 'Заказчик: ООО «Ромашка» ИНН 7707083893', { hasType: ['ЗАКАЗЧИК'] });
test('Исполнитель вся строка', 'Исполнитель: ИП Петров Иван Сергеевич', { hasType: ['ИСПОЛНИТЕЛЬ'], notContains: ['[PII_FIO'] });
test('Клиент', 'Клиент: АО «Сбербанк»', { hasType: ['ЗАКАЗЧИК'] });
test('Поставщик', 'Поставщик: ООО «Ромашка»', { hasType: ['ИСПОЛНИТЕЛЬ'] });

// ===== ROUNDTRIP =====
console.log('\n=== ROUNDTRIP ===');
test('Полный roundtrip',
  'Иванов Иван Иванович, ИНН 770708389345, тел. +7 916 123-45-67, email ivan@example.com, ООО «Ромашка»',
  { roundtrip: true, minReplacements: 4 }
);
test('Roundtrip паспорт',
  'Паспорт серия 45 08 номер 123456, выдан 15.03.2010',
  { roundtrip: true }
);

// ===== CUSTOM NAMES =====
console.log('\n=== CUSTOM NAMES ===');
test('Custom name точное совпадение',
  'Клиент Алексей Петров заключил договор.',
  { contains: ['[PII_CUSTOM_1]'] },
  ['Алексей Петров']
);
test('Два custom names',
  'Клиент Алексей Петров и Марина Сидорова подписали.',
  { contains: ['[PII_CUSTOM_1]', '[PII_CUSTOM_2]'] },
  ['Алексей Петров', 'Марина Сидорова']
);

// ===== URL =====
console.log('\n=== URL ===');
test('URL https', 'Подробнее: https://example.com/path?q=1', { hasType: ['URL'] });
test('URL http', 'Сайт: http://internal.corp/api/v1', { hasType: ['URL'] });
test('URL www без протокола', 'Сайт www.example.com доступен.', { hasType: ['URL'] });
test('URL не перебивает email', 'Пишите user@example.com', { hasType: ['EMAIL'], notContains: ['[PII_URL'] });
test('URL roundtrip', 'Документ: https://docs.example.com/report.pdf — актуален.', { roundtrip: true, hasType: ['URL'] });

// ===== АНГЛИЙСКИЕ ИМЕНА =====
console.log('\n=== АНГЛИЙСКИЕ ИМЕНА ===');
test('EN Имя+Фамилия (Andrei Petrov)', 'Contact: Andrei Petrov.', { hasType: ['FIO'] });
test('EN Имя+Фамилия (Maria Ivanova)', 'Maria Ivanova confirmed the order.', { hasType: ['FIO'] });
test('EN Имя+Фамилия (Vladimir Putin)', 'Signed by Vladimir Putin.', { hasType: ['FIO'] });
test('EN два имени через and', 'Prepared by Vladimir and Maksim.', { hasType: ['FIO'] });
test('EN обращение Dear', 'Dear Andrei, please confirm.', { hasType: ['FIO'] });
test('EN обращение Hi', 'Hi Natalia, the report is ready.', { hasType: ['FIO'] });
test('EN имя в начале + запятая', 'Ivan, please review the document.', { hasType: ['FIO'] });
test('EN имя перед скобкой', 'Vladimir (new employee) joined.', { hasType: ['FIO'] });
test('EN слово не из словаря — не ловится', 'John (manager) approved.', { notContains: ['[PII_FIO_'] });

// ===== ОДИНОЧНЫЕ ИМЕНА (словарный поиск в контексте) =====
console.log('\n=== ОДИНОЧНЫЕ ИМЕНА ===');
test('Имя после обращения уважаемый', 'Уважаемый Максим, спасибо за работу!', { hasType: ['FIO'] });
test('Имя после обращения уважаемая', 'Уважаемая Мария, ваш заказ готов.', { hasType: ['FIO'] });
test('Имя после привет', 'Привет Иван, как дела?', { hasType: ['FIO'] });
test('Имя после здравствуйте', 'Здравствуйте Ольга, рады вас видеть.', { hasType: ['FIO'] });
test('Имя после метки "Имя:"', 'Имя: Дмитрий', { hasType: ['FIO'] });
test('Имя после метки "Зовут:"', 'Зовут: Татьяна.', { hasType: ['FIO'] });
test('Имя после метки "Пациент:"', 'Пациент: Владимир', { hasType: ['FIO'] });
test('Имя в начале строки + запятая', 'Максим, добрый день!', { hasType: ['FIO'] });
test('Имя в середине предложения — не ловится', 'Спасибо Максиму за помощь.', { notContains: ['[PII_FIO_'] });
test('Слово не из словаря — не ловится', 'Компания, добрый день!', { notContains: ['[PII_FIO_'] });
test('Имя+Фамилия порядок (Андрей Пятов)', 'Со стороны Яндекса: Андрей Пятов.', { hasType: ['FIO'] });
test('Имя+Фамилия порядок (Мария Иванова)', 'Мария Иванова подтвердила заказ.', { hasType: ['FIO'] });
test('Два имени через и (Владимир и Максим)', 'Ответственные: Владимир и Максим.', { hasType: ['FIO'] });
test('Два имени через и в тексте', 'Конкретные примеры обещали прислать (готовят Владимир и Максим).', { hasType: ['FIO'] });
test('Имя после метки Ответственные:', 'Ответственный: Сергей.', { hasType: ['FIO'] });
test('Имя перед скобкой с описанием', 'Владимир (новый сотрудник, ведет запрос).', { hasType: ['FIO'] });
test('Имя перед скобкой — список', 'Технические контакты: Николаев Андрей, Владимир (куратор), Максим (исполнитель).', { minReplacements: 2 });

// ===== FALSE POSITIVES =====
console.log('\n=== FALSE POSITIVES ===');
test('Обычный текст без PII', 'Привет, как дела? Сегодня хорошая погода.', { replacedCount: 0 });
test('Одно слово — не ФИО', 'Стол стоит в углу.', { notContains: ['[PII_FIO'] });
test('01.02 не дата рождения (нет года)', 'Позиция 01.02 пункта 3', { notContains: ['[PII_BIRTHDATE'] });
test('КБК-код не банковский счёт', 'код 18210501011011000110 назначение', { notContains: ['[PII_BANK_ACCOUNT'] });

// ===== РЕАЛЬНЫЙ ПРИМЕР ИЗ ЗАДАЧИ =====
console.log('\n=== РЕАЛЬНЫЙ ПРИМЕР (банковское уведомление) ===');
const REAL_INPUT = 'Вам пришло 23332 RUB от УФК по г. Санкт-Петербургу(МЕЖРАЙОННАЯ ИФНС РОССИИ № 26 ПО САНКТ-ПЕТЕРБУРГУ) назначение 18210501011011000110;ст. 78 НК РФ, год: 2021 решение N 1202099 от 24.12.2021 ФИО: МИТРОФАНОВ ВИТАЛИЙ АЛЕКСЕЕВИЧ (ИП), ИНН:781302480404 Наименование НО: Межрайонная инспекция Федеральной налоговой службы N26 по. Остаток: 23332.57 RUB';
test('ФИО в ALL CAPS из уведомления', REAL_INPUT, { hasType: ['FIO'] });
test('ИНН без лишнего PHONE', REAL_INPUT, { hasType: ['INN_FL'], notContains: ['[PII_PHONE'] });
test('КБК-код не ловится как счёт', REAL_INPUT, { notContains: ['[PII_BANK_ACCOUNT'] });
test('Дата из уведомления', REAL_INPUT, { hasType: ['BIRTHDATE'] });
test('Roundtrip уведомления', REAL_INPUT, { roundtrip: true });

// ===== РЕАЛЬНЫЙ ДОГОВОР =====
console.log('\n=== РЕАЛЬНЫЙ ДОГОВОР ===');
const CONTRACT = `ДОГОВОР № 2024/ИТ-045
г. Москва                                                     01.03.2024

Заказчик: ООО «ТехноСервис» ИНН 7707083893 КПП 770701001 ОГРН 1027700132195
Исполнитель: ИП Петров Иван Сергеевич ИНН 770708389345 ОГРНИП 304770000190377

Контактное лицо: Директор Сидоров Алексей Михайлович
Телефон: +7 (495) 123-45-67
Email: info@technoservis.ru

Банк: ПАО «Сбербанк»
БИК 044525225
р/с 40702810538000000001
к/с 30101810400000000225

Паспорт серия 45 08 номер 123456
СНИЛС 112-233-445-95

Адрес: г. Москва, ул. Тверская, д. 14, офис 301`.trim();

const { result: cResult, meta: cMeta } = anonymize(CONTRACT);
const types = [...new Set(cMeta.map(m => m.entityType))];
const roundOK = deanonymize(cResult, cMeta) === CONTRACT;
if (cMeta.length >= 12 && roundOK) {
  console.log(`  ✅ Договор: ${cMeta.length} фрагментов, типы: ${types.join(', ')}`);
  pass++;
} else {
  console.log(`  ❌ Договор: ${cMeta.length} фрагментов, roundtrip=${roundOK}`);
  console.log(`     Типы: ${types.join(', ')}`);
  fail++;
}

console.log(`\n${'='.repeat(55)}`);
console.log(`ИТОГ: ${pass} ✅  |  ${fail} ❌  |  всего: ${pass + fail}`);
if (fail > 0) process.exit(1);
