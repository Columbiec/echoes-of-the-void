import { AudioEffects } from './audio.js';
import { HEIGHT, WIDTH, MISSIONS, SECTORS, UPGRADES } from './data.js';
import { Run } from './engine.js';
import { Renderer } from './render.js';
import { loadSave, storeSave } from './save.js';

const $ = id => document.getElementById(id);
const canvas = $('canvas');
const overlay = $('overlay');
const save = loadSave();
const audio = new AudioEffects(save.muted);
const renderer = new Renderer(canvas, SECTORS);
const preview = new Renderer($('preview'), SECTORS);
const keys = new Set();
const input = { x: 0, y: 0, ax: WIDTH / 2, ay: 0, fire: false, dash: false };
const moveTouch = { x: 0, y: 0 };
const fpsStep = 1 / 120;
let selected = Math.min(save.cleared, MISSIONS.length - 1);
let run = null;
let mode = 'hub';
let clock = 0;
let accumulator = 0;
let previous = 0;
let lastHud = -1;
let dialogKey = '';

function create(tag, className, label) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (label !== undefined) node.textContent = label;
  return node;
}

function button(label, callback, className) {
  const node = create('button', className, label);
  node.type = 'button';
  node.addEventListener('click', callback);
  return node;
}

function persist(note = '') {
  const written = storeSave(save);
  $('hub-message').textContent = written ? note : 'Браузер заблокировал сохранение. Прогресс доступен до закрытия страницы.';
}

function drawHub() {
  $('records').textContent = `${save.cleared} / ${MISSIONS.length}`;
  $('bank').textContent = save.bank;
  $('run-count').textContent = save.runs;
  $('owned-count').textContent = `${save.owned.length} / ${UPGRADES.length} УСТАНОВЛЕНО`;
  $('archive-count').textContent = `${save.cleared} / ${MISSIONS.length}`;
  const memories = MISSIONS.slice(0, save.cleared).map(m => {
    const row = create('p');
    row.append(create('strong', '', m.name), document.createTextNode(` · «${m.memory}»`));
    return row;
  });
  $('memories').replaceChildren(...(memories.length ? memories : [create('p', '', 'Каждая победа добавляет сюда запись экипажа.')]));
  $('missions').replaceChildren(...MISSIONS.map((mission, index) => {
    const sector = SECTORS[mission.sector];
    const row = button(undefined, () => {
      selected = index;
      drawHub();
      $('missions').children[index].focus();
    }, 'mission-row');
    row.style.setProperty('--sector', sector.color);
    row.disabled = index > save.cleared;
    row.setAttribute('aria-pressed', selected === index);
    row.append(create('span', 'mission-number', String(index + 1).padStart(2, '0')),
      create('strong', '', mission.name),
      create('small', index < save.cleared ? 'done' : '', index < save.cleared ? '✓ ' + sector.name : sector.name + (row.disabled ? ' · 🔒' : '')));
    return row;
  }));
  const mission = MISSIONS[selected];
  $('mission-info').textContent = `${SECTORS[mission.sector].description} 5 мин · ${mission.quota} целей${selected === MISSIONS.length - 1 ? ' · Страж' : ''}`;
  $('shop').replaceChildren(...UPGRADES.map(item => {
    const owned = save.owned.includes(item.id);
    const locked = !owned && save.cleared < (item.unlock ?? 0);
    const card = create('article', owned ? 'upgrade is-owned' : 'upgrade');
    const icon = create('span', 'upgrade-icon', item.icon);
    icon.setAttribute('aria-hidden', 'true');
    const buy = button(owned ? '✓ Установлено' : locked ? `Открытие: ${item.unlock} зап.` : `◇ ${item.cost} · Купить`, () => {
      if (locked || save.bank < item.cost || save.owned.includes(item.id)) return;
      save.bank -= item.cost;
      save.owned.push(item.id);
      audio.unlock();
      audio.play('pickup');
      persist(`«${item.name}» установлено.`);
      drawHub();
      $('shop').querySelector('button:not(:disabled)')?.focus({ preventScroll: true });
    });
    buy.disabled = owned || locked || save.bank < item.cost;
    buy.setAttribute('aria-label', owned ? `${item.name} установлено` : locked ? `${item.name}: требуется записей — ${item.unlock}` : `Купить «${item.name}» за ${item.cost}`);
    card.append(icon, create('h3', '', item.name), create('p', '', item.description), buy);
    return card;
  }));
  preview.resize();
  preview.draw(null, 0, mission.sector);
}

function clearInput() {
  keys.clear();
  input.fire = false;
  input.dash = false;
  moveTouch.x = moveTouch.y = 0;
}

function setMode(next) {
  mode = next;
  const hub = next === 'hub';
  $('hub').hidden = !hub;
  $('game').hidden = hub;
  $('shell').classList.toggle('in-run', !hub);
  $('pause').disabled = mode !== 'play';
  overlay.hidden = next === 'play' || hub;
  if (overlay.hidden) dialogKey = '';
}

function showDialog(key, kicker, title, description, buttons) {
  if (dialogKey === key) return;
  dialogKey = key;
  $('dialog-kicker').textContent = kicker;
  $('dialog-title').textContent = title;
  $('dialog-text').textContent = description;
  $('dialog-actions').replaceChildren(...buttons);
  buttons[0]?.focus({ preventScroll: true });
}

function start() {
  if (selected > save.cleared || mode !== 'hub') return;
  audio.unlock();
  audio.play('signal');
  run = new Run(selected, save.owned, effect => audio.play(effect));
  input.ax = WIDTH / 2;
  input.ay = 0;
  clearInput();
  accumulator = 0;
  lastHud = -1;
  $('sector').textContent = SECTORS[run.mission.sector].name.toUpperCase();
  $('signal').textContent = run.mission.name;
  setMode('play');
  window.scrollTo(0, 0);
  renderer.resize();
  updateHud(true);
}

function returnToHub() {
  const win = run?.result === 'win';
  if (win) selected = Math.min(save.cleared, MISSIONS.length - 1);
  run = null;
  clearInput();
  setMode('hub');
  drawHub();
  $('launch').focus({ preventScroll: true });
}

function settle() {
  if (mode === 'result') return;
  const win = run.result === 'win';
  const abandoned = run.result === 'abandoned';
  const bump = win ? run.mission.bonus : abandoned ? 0 : 3;
  const newRecord = win && run.index === save.cleared;
  if (newRecord) save.cleared++;
  save.bank += run.fragments + bump;
  save.runs++;
  save.kills += run.kills;
  persist();
  clearInput();
  setMode('result');
  updateHud(true);
  if (win && !run.bossStarted) audio.play('win');
  const title = save.cleared === MISSIONS.length && newRecord ? 'Архив восстановлен' : win ? 'Сигнал восстановлен' : abandoned ? 'Забег завершён' : 'Связь потеряна';
  const record = newRecord ? `\n\n«${run.mission.memory}»` : '';
  const reward = abandoned ? '' : ` · ${win ? 'Премия' : 'Восстановление Эха'}: ${bump}`;
  showDialog('results', run.mission.name.toUpperCase(), title,
    `Уничтожено целей: ${run.kills} · В банк: +${run.fragments + bump} ◇\nПодобрано: ${run.fragments}${reward}${record}`,
    [button('Вернуться в хаб →', returnToHub, 'primary')]);
}

function resume() {
  audio.unlock();
  accumulator = 0;
  clearInput();
  if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
  setMode('play');
}

function pause() {
  if (mode !== 'play') return;
  clearInput();
  setMode('pause');
  showDialog('pause', 'СВЯЗЬ ПРИОСТАНОВЛЕНА', 'Пауза', 'Время и противники остановлены.',
    [button('Продолжить', resume, 'primary'), button('Завершить забег', () => {
      run.result = 'abandoned';
      settle();
    })]);
}

function offerBoosts() {
  clearInput();
  setMode('boost');
  showDialog('boost', 'СИНХРОНИЗАЦИЯ', 'Выбери модуль', 'Модуль применяется до конца этого забега.', run.choices.map(item => {
    const action = button(undefined, () => {
      run.choose(item.id);
      resume();
    }, 'boost');
    action.append(create('strong', '', item.name), create('span', '', item.description));
    return action;
  }));
}

function updateHud(force = false) {
  if (!force && clock - lastHud < 0.1) return;
  lastHud = clock;
  const remain = Math.max(0, Math.ceil(run.mission.duration - run.elapsed));
  $('clock').textContent = `${String(Math.floor(remain / 60)).padStart(2, '0')}:${String(remain % 60).padStart(2, '0')}`;
  $('quota').textContent = `${Math.min(run.kills, run.mission.quota)} / ${run.mission.quota}`;
  $('fragments').textContent = run.fragments;
  $('hp').max = run.stats.hp;
  $('hp').value = run.player.hp;
  $('hp-value').textContent = `${Math.ceil(run.player.hp)} / ${run.stats.hp}`;
  $('dash-status').textContent = run.player.dash <= 0 ? 'рывок готов' : `рывок через ${Math.ceil(run.player.dash)} с`;
  $('boss-hud').hidden = !run.boss?.live;
  if (run.boss?.live) {
    $('boss-hp').max = run.boss.maxHp;
    $('boss-hp').value = run.boss.hp;
  }
  $('banner').textContent = run.bossStarted ? '' : remain === 0 ? 'ВЫПОЛНИ КВОТУ ДЛЯ ЭВАКУАЦИИ' :
    run.elapsed % 60 < 3 ? `ВОЛНА ${run.wave} / 5` : '';
}

function point(event) {
  const rect = canvas.getBoundingClientRect();
  input.ax = (event.clientX - rect.x) * WIDTH / rect.width;
  input.ay = (event.clientY - rect.y) * HEIGHT / rect.height;
}

canvas.addEventListener('pointermove', point);
canvas.addEventListener('pointerdown', event => {
  if (mode !== 'play' || event.button !== 0 || event.pointerType === 'touch') return;
  point(event);
  canvas.setPointerCapture(event.pointerId);
  input.fire = true;
  audio.unlock();
});
for (const name of ['pointerup', 'pointercancel', 'lostpointercapture']) canvas.addEventListener(name, () => { input.fire = false; });
canvas.addEventListener('contextmenu', event => event.preventDefault());

function bindPad(node, change, release) {
  let pointer = null;
  let startX, startY;
  node.addEventListener('pointerdown', event => {
    if (mode !== 'play' || pointer !== null) return;
    pointer = event.pointerId;
    startX = event.clientX;
    startY = event.clientY;
    node.setPointerCapture(pointer);
    change(0, 0, event);
    audio.unlock();
  });
  node.addEventListener('pointermove', event => {
    if (mode === 'play' && event.pointerId === pointer) change(event.clientX - startX, event.clientY - startY, event);
  });
  for (const name of ['pointerup', 'pointercancel', 'lostpointercapture']) node.addEventListener(name, event => {
    if (event.pointerId !== pointer) return;
    pointer = null;
    release();
  });
}

bindPad($('touch-move'), (x, y) => {
  const length = Math.hypot(x, y);
  moveTouch.x = length > 7 ? x / length : 0;
  moveTouch.y = length > 7 ? y / length : 0;
}, () => { moveTouch.x = moveTouch.y = 0; });
bindPad($('touch-aim'), (x, y) => {
  const angle = Math.hypot(x, y) > 7 ? Math.atan2(y, x) : run.player.angle;
  input.ax = run.player.x + Math.cos(angle) * 800;
  input.ay = run.player.y + Math.sin(angle) * 800;
  input.fire = true;
}, () => { input.fire = false; });
$('touch-dash').addEventListener('click', () => { if (mode === 'play') input.dash = true; });

const moveKeys = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowLeft', 'ArrowDown', 'ArrowRight', 'Space']);
window.addEventListener('keydown', event => {
  if (event.code === 'Escape' && !event.repeat) {
    if (mode === 'play') pause();
    else if (mode === 'pause') resume();
    return;
  }
  if (mode !== 'play' || !moveKeys.has(event.code)) return;
  event.preventDefault();
  keys.add(event.code);
  if (event.code === 'Space' && !event.repeat) input.dash = true;
});
window.addEventListener('keyup', event => keys.delete(event.code));
window.addEventListener('blur', () => { clearInput(); pause(); });
document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); });

$('launch').addEventListener('click', start);
$('pause').addEventListener('click', pause);
function labelMute() {
  $('mute').textContent = save.muted ? 'Звук выкл.' : 'Звук вкл.';
  $('mute').setAttribute('aria-pressed', String(save.muted));
}
$('mute').addEventListener('click', () => {
  save.muted = !save.muted;
  audio.muted = save.muted;
  audio.unlock();
  labelMute();
  persist();
});
$('fullscreen').hidden = !document.fullscreenEnabled;
$('fullscreen').addEventListener('click', async () => {
  try {
    if (document.fullscreenElement) await document.exitFullscreen();
    else await document.documentElement.requestFullscreen();
    $('fullscreen').blur();
  } catch {
    $('fullscreen').textContent = 'Полный экран недоступен';
  }
});
document.addEventListener('fullscreenchange', () => {
  $('fullscreen').textContent = document.fullscreenElement ? 'Выйти из полного экрана' : 'Полный экран';
});
const observer = new ResizeObserver(() => {
  if (mode === 'hub') { preview.resize(); preview.draw(null, 0, MISSIONS[selected].sector); }
  else renderer.resize();
});
observer.observe(canvas);
observer.observe($('preview'));

function frame(timestamp) {
  const delta = previous ? Math.min((timestamp - previous) / 1000, 0.1) : 0;
  previous = timestamp;
  clock += delta;
  if (run) {
    if (mode === 'play') {
      input.x = Number(keys.has('KeyD') || keys.has('ArrowRight')) - Number(keys.has('KeyA') || keys.has('ArrowLeft')) || moveTouch.x;
      input.y = Number(keys.has('KeyS') || keys.has('ArrowDown')) - Number(keys.has('KeyW') || keys.has('ArrowUp')) || moveTouch.y;
      accumulator += delta;
      while (accumulator >= fpsStep && mode === 'play') {
        run.update(fpsStep, input);
        accumulator -= fpsStep;
        input.dash = false;
        if (run.result) settle();
        else if (run.choices.length) offerBoosts();
      }
      updateHud();
    }
    renderer.draw(run, clock);
  }
  requestAnimationFrame(frame);
}

labelMute();
drawHub();
requestAnimationFrame(frame);
