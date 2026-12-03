export const WIDTH = 1120;
export const HEIGHT = 630;

export const ENEMIES = {
  drone: { name: 'Ищейка', role: 'chase', hp: 28, speed: 101, radius: 12, damage: 15, color: '#ff697f', reward: 1 },
  mite: { name: 'Искра', role: 'chase', hp: 12, speed: 165, radius: 8, damage: 10, color: '#ffa66c', reward: 1 },
  sentry: { name: 'Дозорный', role: 'shoot', hp: 38, speed: 78, radius: 15, damage: 13, color: '#ff9ae6', reward: 2, interval: 2.45, range: 265 },
  ram: { name: 'Таран', role: 'dash', hp: 60, speed: 86, radius: 17, damage: 23, color: '#ff8155', reward: 2, interval: 3.2 },
  tank: { name: 'Бастион', role: 'tank', hp: 121, speed: 58, radius: 23, damage: 25, color: '#ffc969', reward: 3 },
  weaver: { name: 'Ткач', role: 'spread', hp: 48, speed: 96, radius: 14, damage: 12, color: '#b299ff', reward: 2, interval: 2.7, range: 295 },
  core: { name: 'Страж Ядра', role: 'boss', hp: 2350, speed: 54, radius: 46, damage: 22, color: '#ff5c9d', reward: 25, interval: 1.15 },
};

export const SECTORS = [
  { code: '01', name: 'Док Ω', color: '#6cf6d2', rgb: '108,246,210', dark: '#071a20', pattern: 'dock', description: 'Погрузочные линии и патрульные дроны.' },
  { code: '02', name: 'Биокупол', color: '#d8ef79', rgb: '216,239,121', dark: '#141b12', pattern: 'garden', description: 'Заросшие отсеки, стаи и тяжёлые машины.' },
  { code: '03', name: 'Ядро', color: '#bca3ff', rgb: '188,163,255', dark: '#171329', pattern: 'core', description: 'Кольца реактора и защита центрального архива.' },
];

const signal = (sector, name, memory, quota, bonus, interval, cap, waves) =>
  ({ sector, name, memory, quota, bonus, interval, cap, waves, duration: 300 });

export const MISSIONS = [
  signal(0, 'Пробуждение', 'Я проснулась в доке. Станция узнала мой голос, но не открыла шлюз.', 44, 23, 3.3, 12, [
    ['drone'], ['drone','drone','mite'], ['drone','mite','sentry'], ['drone','sentry','mite'], ['drone','mite','sentry','ram'],
  ]),
  signal(0, 'Последний шаттл', 'Экипаж ушёл на последнем шаттле. Кто-то остался, чтобы закрыть док изнутри.', 55, 30, 2.8, 14, [
    ['drone','mite'], ['sentry','drone','ram'], ['ram','mite','drone'], ['sentry','ram','mite'], ['tank','mite','sentry','ram'],
  ]),
  signal(1, 'Дикий рост', 'В биокуполе снова что-то растёт. Инженеры направили остаток энергии сюда.', 62, 37, 2.7, 16, [
    ['mite','drone','mite'], ['mite','tank','drone'], ['ram','mite','tank'], ['tank','sentry','mite'], ['mite','weaver','tank'],
  ]),
  signal(1, 'Карантин', 'Мы заперлись здесь, чтобы защитить семена. Изоляция разбудила охрану.', 70, 44, 2.5, 17, [
    ['mite','tank','mite'], ['tank','ram','mite'], ['weaver','ram','mite'], ['tank','tank','sentry','mite'], ['ram','weaver','mite','tank'],
  ]),
  signal(2, 'Обратный отсчёт', 'До отключения реактора осталось пять минут. Я успею записать имена.', 80, 52, 2.35, 18, [
    ['weaver','drone','mite'], ['weaver','sentry','mite'], ['ram','weaver','drone'], ['weaver','tank','sentry','mite'], ['weaver','ram','tank','drone'],
  ]),
  signal(2, 'Сердце пустоты', 'Я осталась у терминала. Если Эхо найдёт нас, пусть вернёт наши имена домой.', 90, 70, 2.2, 20, [
    ['weaver','sentry','mite'], ['tank','weaver','ram'], ['weaver','ram','mite','sentry'], ['weaver','tank','ram','mite'], ['tank','weaver','weaver','ram','mite'],
  ]),
];

export const UPGRADES = [
  { id: 'caliber', name: 'Импульсный калибр', icon: '⌁', cost: 14, description: '+5 урона за попадание.', mods: { damage: 5 } },
  { id: 'plating', name: 'Бронепластины', icon: '⬡', cost: 14, description: '+28 к максимальной прочности.', mods: { hp: 28 } },
  { id: 'servo', name: 'Сервоприводы', icon: '↗', cost: 12, description: '+36 к скорости движения.', mods: { speed: 36 } },
  { id: 'overclock', unlock: 1, name: 'Разгон конденсатора', icon: 'ϟ', cost: 20, description: '+1,7 выстрела в секунду.', mods: { rate: 1.7 } },
  { id: 'magnet', unlock: 1, name: 'Сборщик эха', icon: '◈', cost: 16, description: '+100 к радиусу притяжения фрагментов и аптечек.', mods: { magnet: 100 } },
  { id: 'pierce', unlock: 2, name: 'Фазовый затвор', icon: '⇥', cost: 29, description: 'Снаряд пробивает ещё одного врага.', mods: { pierce: 1 } },
  { id: 'shield', unlock: 2, name: 'Аварийный щит', icon: '◉', cost: 24, description: 'Поглощает один удар. Восстановление за 22 с.', mods: { shield: 1 } },
  { id: 'repair', unlock: 2, name: 'Авторемонт', icon: '+', cost: 27, description: 'Восстанавливает 1,2 прочности в секунду.', mods: { regen: 1.2 } },
  { id: 'split', unlock: 5, name: 'Двойной контур', icon: '⋔', cost: 37, description: 'Добавляет боковой выстрел с 60% базового урона.', mods: { extra: 1 } },
  { id: 'collector', unlock: 4, name: 'Код памяти', icon: '◇', cost: 22, description: '+1 фрагмент при каждом подборе фрагмента.', mods: { salvage: 1 } },
  { id: 'dash', unlock: 3, name: 'Фазовый рывок', icon: '≫', cost: 21, description: 'Рывок длиннее на 25%, перезарядка быстрее на 1 с.', mods: { dashPower: 1, dashRecovery: 1 } },
  { id: 'critical', unlock: 5, name: 'Резонатор', icon: '✧', cost: 32, description: 'Каждый четвёртый выстрел наносит двойной урон.', mods: { critical: 1 } },
];

export const BOOSTS = [
  { id: 'pulse', name: 'Ударный импульс', description: '+6 урона до конца забега.', mods: { damage: 6 } },
  { id: 'rapid', name: 'Горячий контур', description: '+2 выстрела в секунду до конца забега.', mods: { rate: 2 } },
  { id: 'patch', name: 'Ремонтный пакет', description: '+20 к максимуму и сразу +45 прочности.', mods: { hp: 20 }, heal: 45 },
  { id: 'phase', name: 'Фазовый сердечник', description: 'Снаряд пробивает ещё одного врага.', mods: { pierce: 1 } },
  { id: 'medic', name: 'Ремонтный рой', description: 'Восстанавливает 1,5 прочности в секунду.', mods: { regen: 1.5 } },
  { id: 'scope', name: 'Разветвитель', description: 'Добавляет боковой выстрел.', mods: { extra: 1 } },
];
