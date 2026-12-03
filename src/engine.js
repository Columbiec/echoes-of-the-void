import { BOOSTS, ENEMIES, HEIGHT, MISSIONS, UPGRADES, WIDTH } from './data.js';

const TAU = Math.PI * 2;
const START = { hp: 100, speed: 224, damage: 15, rate: 5.2, magnet: 63, pierce: 0,
  shield: 0, regen: 0, extra: 0, salvage: 0, dashPower: 0, dashRecovery: 0, critical: 0 };
const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
const hit = (a, b) => (a.x - b.x) ** 2 + (a.y - b.y) ** 2 < (a.radius + b.radius) ** 2;

function applyMods(stats, mods) {
  for (const [key, amount] of Object.entries(mods)) stats[key] += amount;
}

function acquire(pool) {
  const idle = pool.find(entry => !entry.live);
  const item = idle ?? {};
  if (!idle) pool.push(item);
  item.live = true;
  return item;
}

export class Run {
  constructor(index, owned, sound = () => {}, random = Math.random) {
    this.index = index;
    this.mission = MISSIONS[index];
    this.sound = sound;
    this.random = random;
    this.stats = { ...START };
    for (const upgrade of UPGRADES) if (owned.includes(upgrade.id)) applyMods(this.stats, upgrade.mods);
    this.player = { x: WIDTH / 2, y: HEIGHT / 2, radius: 11, hp: this.stats.hp, angle: -Math.PI / 2,
      immunity: 0, dash: 0, dashTime: 0, dashX: 0, dashY: 0, shield: 0 };
    this.enemies = [];
    this.shots = [];
    this.drops = [];
    this.particles = [];
    this.elapsed = 0;
    this.kills = 0;
    this.fragments = 0;
    this.cooldown = 0;
    this.spawnIn = 1.4;
    this.shotCount = 0;
    this.spawnCount = 0;
    this.enemySerial = 0;
    this.minute = 0;
    this.wave = 1;
    this.chosen = [];
    this.choices = [];
    this.result = null;
    this.boss = null;
    this.bossStarted = false;
    this.hazard = null;
    this.hazardCycle = -1;
    this.flash = 0;
  }

  burst(x, y, color, count, power = 100) {
    for (let i = 0; i < count; i++) {
      const angle = this.random() * TAU;
      const speed = this.random() * power;
      const life = 0.18 + this.random() * 0.35;
      Object.assign(acquire(this.particles), { x, y, color, life, maxLife: life,
        vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed, size: 1 + this.random() * 3 });
    }
  }

  spawn(type) {
    const data = ENEMIES[type];
    const p = this.player;
    let x, y;
    for (let attempt = 0; attempt < 8; attempt++) {
      const side = Math.floor(this.random() * 4);
      x = side === 0 ? 20 : side === 1 ? WIDTH - 20 : 38 + this.random() * (WIDTH - 76);
      y = side === 2 ? 20 : side === 3 ? HEIGHT - 20 : 38 + this.random() * (HEIGHT - 76);
      if (Math.hypot(x - p.x, y - p.y) > 180) break;
    }
    const hp = Math.round(data.hp * (type === 'core' ? 1 : 1 + this.index * 0.075));
    const enemy = Object.assign(acquire(this.enemies), { serial: ++this.enemySerial, type, data, x, y, hp, maxHp: hp,
      radius: data.radius, angle: 0, cooldown: 0.8 + this.random() * 1.3, age: 0,
      windup: 0, dashTime: 0, heading: 0, attack: 0, flash: 0 });
    this.burst(x, y, data.color, 9);
    return enemy;
  }

  fire(x, y, angle, speed, damage, color, hostile = false, pierce = 0) {
    const shot = acquire(this.shots);
    const touched = shot.touched ?? new Set();
    touched.clear();
    Object.assign(shot, { x, y, angle, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed,
      damage, color, hostile, pierce, touched, radius: hostile ? 5 : 3, life: hostile ? 4 : 1.7 });
  }

  harm(damage) {
    const p = this.player;
    if (p.immunity > 0) return;
    if (this.stats.shield && p.shield <= 0) {
      p.shield = 22;
      this.burst(p.x, p.y, '#7bffe1', 17, 200);
      this.sound('pickup');
    } else {
      p.hp = Math.max(0, p.hp - damage);
      this.flash = 0.18;
      this.burst(p.x, p.y, '#ff697f', 13, 170);
      this.sound('hurt');
    }
    p.immunity = 0.58;
  }

  drop(x, y, kind, value) {
    Object.assign(acquire(this.drops), { x, y, kind, value, life: 22 });
  }

  kill(enemy) {
    enemy.live = false;
    this.kills++;
    const { x, y, data } = enemy;
    if (enemy !== this.boss && this.kills % 3 === 1) this.drop(x, y, 'memory', data.reward);
    if (this.kills % 7 === 0) this.drop(x + 12, y, 'heal', 23);
    this.burst(x, y, data.color, enemy === this.boss ? 65 : 12, 150);
    this.sound(enemy === this.boss ? 'win' : 'hit');
    if (enemy === this.boss) {
      this.fragments += data.reward + this.stats.salvage;
      this.result = 'win';
    }
  }

  choose(id) {
    const boost = this.choices.find(item => item.id === id);
    if (!boost || this.result) return;
    applyMods(this.stats, boost.mods);
    this.player.hp = Math.min(this.stats.hp, this.player.hp + (boost.heal ?? 0));
    this.chosen.push(id);
    this.choices = [];
    this.sound('pickup');
  }

  updatePlayer(dt, input) {
    const p = this.player;
    const s = this.stats;
    const length = Math.hypot(input.x, input.y) || 1;
    const mx = input.x / length;
    const my = input.y / length;
    p.angle = Math.atan2(input.ay - p.y, input.ax - p.x);
    p.immunity -= dt;
    p.shield -= dt;
    p.dash -= dt;
    p.dashTime -= dt;
    p.hp = Math.min(s.hp, p.hp + s.regen * dt);
    if (input.dash && p.dash <= 0) {
      p.dash = 4 - s.dashRecovery;
      p.dashTime = 0.18 + s.dashPower * 0.045;
      p.immunity = Math.max(p.immunity, p.dashTime + 0.04);
      p.dashX = mx || my ? mx : Math.cos(p.angle);
      p.dashY = mx || my ? my : Math.sin(p.angle);
      this.burst(p.x, p.y, '#7bffe1', 16, 200);
      this.sound('dash');
    }
    const dashing = p.dashTime > 0;
    const speed = dashing ? 875 : s.speed;
    p.x = clamp(p.x + (dashing ? p.dashX : mx) * speed * dt, 18, WIDTH - 18);
    p.y = clamp(p.y + (dashing ? p.dashY : my) * speed * dt, 18, HEIGHT - 18);
    if (dashing && this.random() < 0.75) this.burst(p.x, p.y, '#7bffe1', 1, 25);
    this.cooldown -= dt;
    if (input.fire && this.cooldown <= 0) {
      this.cooldown = 1 / s.rate;
      const critical = s.critical && ++this.shotCount % 4 === 0;
      const damage = s.damage * (critical ? 2 : 1);
      const x = p.x + Math.cos(p.angle) * 18;
      const y = p.y + Math.sin(p.angle) * 18;
      this.fire(x, y, p.angle, 760, damage, critical ? '#fff29f' : '#9dffe5', false, s.pierce);
      for (let i = 0; i < s.extra; i++) {
        const spread = i === 0 ? -0.15 : 0.15;
        this.fire(x, y, p.angle + spread, 725, damage * 0.6, '#77dbff', false, s.pierce);
      }
      this.burst(x, y, '#9dffe5', 3);
      this.sound('shot');
    }
  }

  updateEnemy(e, dt) {
    const p = this.player;
    const { data } = e;
    e.age += dt;
    e.flash -= dt;
    if (e.age < 0.45) return;
    const dx = p.x - e.x;
    const dy = p.y - e.y;
    const distance = Math.hypot(dx, dy) || 1;
    const aim = Math.atan2(dy, dx);
    e.angle = aim;
    e.cooldown -= dt;
    const ranged = data.role === 'shoot' || data.role === 'spread';
    let vx = dx / distance;
    let vy = dy / distance;
    let speed = data.speed;
    if (ranged) {
      const approach = distance > data.range ? 1 : distance < data.range - 78 ? -0.8 : 0;
      const strafe = data.role === 'spread' ? Math.sin(e.age * 2) * 0.95 : 0.32;
      [vx, vy] = [vx * approach - vy * strafe, vy * approach + vx * strafe];
      if (e.cooldown <= 0 && distance < 490) {
        e.cooldown = data.interval;
        this.fire(e.x, e.y, aim, 245, data.damage, data.color, true);
        if (data.role === 'spread') for (const arc of [-0.24, 0.24]) {
          this.fire(e.x, e.y, aim + arc, 230, data.damage, data.color, true);
        }
      }
    }
    if (data.role === 'dash') {
      e.dashTime -= dt;
      if (e.windup > 0) {
        e.windup -= dt;
        speed = 0;
        if (e.windup <= 0) e.dashTime = 0.34;
      } else if (e.dashTime > 0) {
        vx = Math.cos(e.heading);
        vy = Math.sin(e.heading);
        e.angle = e.heading;
        speed = 415;
      } else if (e.cooldown <= 0 && distance < 380) {
        e.heading = aim;
        e.windup = 0.60;
        e.cooldown = data.interval;
      }
    }
    if (data.role === 'boss') {
      const phase = e.hp > e.maxHp / 2 ? 1 : 2;
      if (distance < 135) speed *= 0.35;
      if (e.cooldown <= 0) {
        e.cooldown = data.interval / (phase === 2 ? 1.32 : 1);
        e.attack++;
        if (e.attack % 3 === 0) {
          const count = phase === 2 ? 20 : 14;
          for (let i = 0; i < count; i++) this.fire(e.x, e.y, i * TAU / count + e.age, 195, data.damage, data.color, true);
        } else {
          for (let i = -phase; i <= phase; i++) this.fire(e.x, e.y, aim + i * 0.20, 270, data.damage, data.color, true);
        }
      }
    }
    e.x = clamp(e.x + vx * speed * dt, e.radius, WIDTH - e.radius);
    e.y = clamp(e.y + vy * speed * dt, e.radius, HEIGHT - e.radius);
    if (hit(e, p)) this.harm(data.damage);
  }

  updateShots(dt) {
    for (const shot of this.shots) {
      if (!shot.live) continue;
      shot.x += shot.vx * dt;
      shot.y += shot.vy * dt;
      shot.life -= dt;
      if (shot.life <= 0 || shot.x < -25 || shot.x > WIDTH + 25 || shot.y < -25 || shot.y > HEIGHT + 25) {
        shot.live = false;
        continue;
      }
      if (shot.hostile) {
        if (hit(shot, this.player)) {
          shot.live = false;
          this.harm(shot.damage);
        }
        continue;
      }
      for (const enemy of this.enemies) {
        if (!enemy.live || enemy.age < 0.45 || shot.touched.has(enemy.serial) || !hit(shot, enemy)) continue;
        shot.touched.add(enemy.serial);
        enemy.hp -= shot.damage;
        enemy.flash = 0.09;
        this.burst(shot.x, shot.y, enemy.data.color, 4);
        if (enemy.hp <= 0) this.kill(enemy);
        if (shot.pierce-- === 0) {
          shot.live = false;
          break;
        }
      }
    }
  }

  updateDrops(dt) {
    const p = this.player;
    for (const item of this.drops) {
      if (!item.live) continue;
      item.life -= dt;
      const distance = Math.hypot(p.x - item.x, p.y - item.y);
      if (distance < 19) {
        if (item.kind === 'heal') p.hp = Math.min(this.stats.hp, p.hp + item.value);
        else this.fragments += item.value + this.stats.salvage;
        this.burst(item.x, item.y, item.kind === 'heal' ? '#b9f880' : '#7bffe1', 7);
        this.sound('pickup');
        item.live = false;
      } else if (distance < this.stats.magnet) {
        const step = Math.min(1, dt * 390 / distance);
        item.x += (p.x - item.x) * step;
        item.y += (p.y - item.y) * step;
      } else if (item.life <= 0) item.live = false;
    }
  }

  updateWaves(dt) {
    const mission = this.mission;
    const minute = Math.min(5, Math.floor((this.elapsed + 1e-8) / 60));
    if (minute !== this.minute) {
      this.minute = minute;
      this.wave = Math.min(5, minute + 1);
      if (minute < 5) {
        this.player.hp = Math.min(this.stats.hp, this.player.hp + 16);
        this.sound('signal');
      }
      if (minute === 1 || minute === 3) {
        const available = BOOSTS.filter(item => !this.chosen.includes(item.id));
        const first = Math.floor(this.random() * available.length);
        this.choices = Array.from({ length: 3 }, (_, i) => available[(first + i) % available.length]);
      }
    }
    if (this.elapsed >= mission.duration && this.kills >= mission.quota && !this.bossStarted) {
      if (this.index < MISSIONS.length - 1) this.result = 'win';
      else {
        this.bossStarted = true;
        this.boss = this.spawn('core');
        this.sound('signal');
      }
    }
    this.spawnIn -= dt;
    const count = this.enemies.reduce((total, enemy) => total + Number(enemy.live), 0);
    const limit = this.bossStarted ? 6 : Math.min(mission.cap, 3 + this.wave * 2 + this.index);
    if (this.spawnIn <= 0 && count < limit && !this.result) {
      this.spawnIn = this.bossStarted ? 4.3 : Math.max(0.85, mission.interval - (this.wave - 1) * 0.28);
      const types = mission.waves[this.wave - 1];
      this.spawn(types[this.spawnCount++ % types.length]);
    }
  }

  updateHazards() {
    if (this.index === 0 || this.elapsed < 23 || this.bossStarted) {
      this.hazard = null;
      return;
    }
    const cycle = Math.floor((this.elapsed - 23) / 18);
    const age = this.elapsed - 23 - cycle * 18;
    const sector = this.mission.sector;
    if (cycle !== this.hazardCycle) {
      this.hazardCycle = cycle;
      const p = this.player;
      const x = clamp(p.x, 130, WIDTH - 130);
      const y = clamp(p.y, 100, HEIGHT - 100);
      this.hazard = sector === 0 ? { x: 0, y: y - 41, w: WIDTH, h: 82, sector } :
        { x, y, r: sector === 1 ? 108 : 128, sector };
    }
    const zone = this.hazard;
    zone.visible = age < 4.5;
    zone.active = age >= 1.8 && zone.visible;
    if (!zone.active) return;
    const p = this.player;
    const inside = sector === 0 ? p.y > zone.y && p.y < zone.y + zone.h :
      Math.hypot(p.x - zone.x, p.y - zone.y) < zone.r;
    if (inside) this.harm(9 + sector * 3);
  }

  update(dt, input) {
    if (this.result || this.choices.length) return;
    this.elapsed += dt;
    this.flash -= dt;
    this.updatePlayer(dt, input);
    this.updateWaves(dt);
    if (this.result || this.choices.length) return;
    this.updateHazards();
    for (const enemy of this.enemies) if (enemy.live) this.updateEnemy(enemy, dt);
    this.updateShots(dt);
    if (this.player.hp <= 0 && !this.result) this.result = 'loss';
    if (!this.result) this.updateDrops(dt);
    for (const particle of this.particles) {
      if (!particle.live) continue;
      particle.life -= dt;
      if (particle.life <= 0) particle.live = false;
      particle.x += particle.vx * dt;
      particle.y += particle.vy * dt;
    }
  }
}
