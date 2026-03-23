const $ = id => document.getElementById(id);

const TYPE_LABELS = {
  ADDRESS: 'Адреса',
  FIO: 'ФИО',
  BANK_ACCOUNT: 'Банковский счёт',
  CORR_ACCOUNT: 'Корр. счёт',
  BIK: 'БИК',
  PHONE: 'Телефоны',
  'ЗАКАЗЧИК': 'Заказчик (ТЗ)',
  'ИСПОЛНИТЕЛЬ': 'Исполнитель (ТЗ)',
  COMPANY: 'Компании',
  EMAIL: 'Email',
  SNILS: 'СНИЛС',
  KPP: 'КПП',
  INN_UL: 'ИНН (юрлицо)',
  INN_FL: 'ИНН (физлицо)',
  PASSPORT_SERIES: 'Серия паспорта',
  PASSPORT_NUMBER: 'Номер паспорта',
  BIRTHDATE: 'Даты',
  OGRN: 'ОГРН',
  OGRNIP: 'ОГРНИП',
  OKTMO: 'ОКТМО',
  CONTRACT_NUMBER: 'Номер договора',
  POLICY_NUMBER: 'Полис ОМС/ДМС',
  CAR_NUMBER: 'Гос. номер авто',
  INITIALS: 'Фамилия и инициалы'
};

async function load() {
  const res = await chrome.runtime.sendMessage({ command: 'getOptions' });
  if (!res.ok) return;
  const opts = res.options || {};
  document.body.classList.toggle('dark-theme', !!opts.darkTheme);
  $('darkTheme').checked = !!opts.darkTheme;
  const container = $('checkboxes');
  container.innerHTML = '';
  const enabled = opts.enabledTypes || res.typeIds || [];
  (res.typeIds || []).forEach(typeId => {
    const label = document.createElement('label');
    const cb = document.createElement('input');
    cb.type = 'checkbox';
    cb.dataset.type = typeId;
    cb.checked = enabled.length === 0 || enabled.includes(typeId);
    label.appendChild(cb);
    label.appendChild(document.createTextNode(TYPE_LABELS[typeId] || typeId));
    container.appendChild(label);
  });
}

$('saveBtn').addEventListener('click', async () => {
  const checkboxes = $('checkboxes').querySelectorAll('input[type=checkbox][data-type]');
  const enabledTypes = [...checkboxes].filter(cb => cb.checked).map(cb => cb.dataset.type);
  const darkTheme = $('darkTheme').checked;
  const res = await chrome.runtime.sendMessage({
    command: 'setOptions',
    options: {
      enabledTypes: enabledTypes.length === checkboxes.length ? [] : enabledTypes,
      darkTheme
    }
  });
  if (res.ok) {
    document.body.classList.toggle('dark-theme', darkTheme);
    $('status').textContent = 'Настройки сохранены';
  } else {
    $('status').textContent = res.error || 'Ошибка';
  }
});

load();
