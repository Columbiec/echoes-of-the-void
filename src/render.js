import { HEIGHT, WIDTH } from './data.js';

const TAU = Math.PI * 2;

function line(ctx, x1, y1, x2, y2) {
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();
}

function ring(ctx, x, y, radius) {
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, TAU);
  ctx.stroke();
}

function polygon(ctx, radius, sides) {
  ctx.beginPath();
  for (let i = 0; i < sides; i++) {
    const angle = TAU * i / sides;
    ctx.lineTo(Math.cos(angle) * radius, Math.sin(angle) * radius);
  }
  ctx.closePath();
}

function backdrop(sector) {
  const surface = document.createElement('canvas');
  surface.width = WIDTH;
  surface.height = HEIGHT;
  const ctx = surface.getContext('2d');
  ctx.fillStyle = '#090f19';
  ctx.fillRect(0, 0, WIDTH, HEIGHT);
  const light = ctx.createRadialGradient(WIDTH * 0.53, HEIGHT * 0.42, 30, WIDTH * 0.53, HEIGHT * 0.42, 645);
  light.addColorStop(0, `rgba(${sector.rgb},.13)`);
  light.addColorStop(0.65, sector.dark);
  light.addColorStop(1, '#080d16');
  ctx.fillStyle = light;
  ctx.fillRect(0, 0, WIDTH, HEIGHT);
  ctx.strokeStyle = `rgba(${sector.rgb},.08)`;
  for (let x = 0; x < WIDTH; x += 35) line(ctx, x, 0, x, HEIGHT);
  for (let y = 0; y < HEIGHT; y += 35) line(ctx, 0, y, WIDTH, y);
  ctx.save();
  ctx.translate(WIDTH / 2, HEIGHT / 2);
  ctx.strokeStyle = `rgba(${sector.rgb},.26)`;
  if (sector.pattern === 'dock') {
    for (const sign of [-1, 1]) {
      ctx.setLineDash([35, 18, 3, 18]);
      line(ctx, -WIDTH / 2, sign * 157, WIDTH / 2, sign * 157);
      ctx.setLineDash([]);
      ctx.strokeRect(-393, sign * 213 - 26, 786, 52);
      for (let x = -359; x <= 360; x += 102) ctx.strokeRect(x, sign * 213 - 14, 53, 28);
    }
    ctx.rotate(Math.PI / 4);
    ctx.strokeRect(-93, -93, 186, 186);
    ctx.strokeRect(-82, -82, 164, 164);
  } else if (sector.pattern === 'garden') {
    for (const x of [-367, -190, 190, 367]) for (const y of [-175, 175]) {
      ctx.save();
      ctx.translate(x, y);
      polygon(ctx, 57, 6);
      ctx.fillStyle = `rgba(${sector.rgb},.09)`;
      ctx.fill();
      ctx.stroke();
      for (let i = 0; i < 13; i++) {
        const angle = i * 2.4;
        const radius = 11 + i * 2.7;
        ring(ctx, Math.cos(angle) * radius, Math.sin(angle) * radius, 2 + i % 4);
      }
      ctx.restore();
    }
    ctx.setLineDash([9, 10]);
    ring(ctx, 0, 0, 110);
  } else {
    for (const r of [62, 92, 161, 197, 250, 283]) {
      ctx.setLineDash(r % 2 ? [7, 10, 52, 16] : []);
      ring(ctx, 0, 0, r);
    }
    for (let i = 0; i < 8; i++) {
      ctx.rotate(TAU / 8);
      line(ctx, 91, 0, 283, 0);
    }
  }
  ctx.restore();
  ctx.strokeStyle = `rgba(${sector.rgb},.34)`;
  ctx.strokeRect(13.5, 13.5, WIDTH - 27, HEIGHT - 27);
  ctx.strokeStyle = `rgba(${sector.rgb},.16)`;
  ctx.strokeRect(21.5, 21.5, WIDTH - 43, HEIGHT - 43);
  ctx.fillStyle = `rgba(${sector.rgb},.38)`;
  ctx.font = '12px monospace';
  ctx.fillText(`MNEMOSYNE  /  SECTOR ${sector.code}`, 31, 42);
  ctx.textAlign = 'right';
  ctx.fillText('◆  ПОЛЕ СИМУЛЯЦИИ', WIDTH - 31, HEIGHT - 31);
  for (const x of [14, WIDTH - 14]) for (const y of [14, HEIGHT - 14]) {
    ctx.fillRect(x - 3, y - 3, 6, 6);
  }
  return surface;
}

export class Renderer {
  constructor(canvas, sectors) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d', { alpha: false });
    this.backdrops = sectors.map(backdrop);
    this.resize();
  }

  resize() {
    const bounds = this.canvas.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.canvas.width = Math.max(1, Math.round(bounds.width * dpr));
    this.canvas.height = Math.max(1, Math.round(bounds.height * dpr));
  }

  draw(run, time, sectorIndex = 0) {
    const ctx = this.ctx;
    ctx.setTransform(this.canvas.width / WIDTH, 0, 0, this.canvas.height / HEIGHT, 0, 0);
    ctx.drawImage(this.backdrops[run?.mission.sector ?? sectorIndex], 0, 0);
    if (!run) return;
    this.hazard(run.hazard, time);
    for (const item of run.drops) {
      if (!item.live) continue;
      ctx.save();
      ctx.translate(item.x, item.y);
      ctx.globalAlpha = item.life < 3 ? 0.65 + Math.sin(time * 14) * 0.3 : 1;
      ctx.fillStyle = item.kind === 'heal' ? '#c8f89f' : '#81ffdc';
      if (item.kind === 'heal') {
        ctx.fillRect(-6, -2, 12, 4);
        ctx.fillRect(-2, -6, 4, 12);
      } else {
        ctx.rotate(time * 1.8);
        ctx.fillRect(-4, -4, 8, 8);
      }
      ctx.restore();
    }
    for (const enemy of run.enemies) if (enemy.live) this.enemy(enemy, time);
    for (const shot of run.shots) {
      if (!shot.live) continue;
      ctx.strokeStyle = shot.color;
      ctx.lineWidth = shot.hostile ? 5 : 3;
      line(ctx, shot.x - shot.vx * 0.016, shot.y - shot.vy * 0.016, shot.x, shot.y);
      ctx.fillStyle = '#fff';
      ctx.fillRect(shot.x - 1, shot.y - 1, 2, 2);
    }
    this.ship(run);
    for (const particle of run.particles) {
      if (!particle.live) continue;
      ctx.globalAlpha = Math.min(1, particle.life / particle.maxLife * 1.3);
      ctx.fillStyle = particle.color;
      ctx.fillRect(particle.x, particle.y, particle.size, particle.size);
    }
    ctx.globalAlpha = 1;
    if (run.flash > 0) {
      ctx.fillStyle = `rgba(255,60,101,${run.flash * 0.8})`;
      ctx.fillRect(0, 0, WIDTH, HEIGHT);
    }
  }

  hazard(zone, time) {
    if (!zone?.visible) return;
    const ctx = this.ctx;
    ctx.save();
    const color = zone.sector === 1 ? '214,243,112' : zone.sector === 2 ? '222,139,255' : '255,164,92';
    ctx.fillStyle = `rgba(${color},${zone.active ? .26 : .075 + Math.sin(time * 10) * .035})`;
    ctx.strokeStyle = `rgba(${color},.72)`;
    ctx.lineWidth = 2;
    if (!zone.active) ctx.setLineDash([6, 8]);
    ctx.beginPath();
    if (zone.sector === 0) ctx.rect(zone.x, zone.y, zone.w, zone.h);
    else ctx.arc(zone.x, zone.y, zone.r, 0, TAU);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  ship(run) {
    const ctx = this.ctx;
    const p = run.player;
    ctx.save();
    ctx.translate(p.x, p.y);
    if (run.stats.shield && p.shield <= 0) {
      ctx.strokeStyle = '#7bffe188';
      ctx.lineWidth = 2;
      ring(ctx, 0, 0, 19);
    }
    ctx.rotate(p.angle);
    if (p.immunity > 0 && Math.floor(p.immunity * 24) % 2) ctx.globalAlpha = 0.45;
    ctx.shadowColor = '#7bffe1';
    ctx.shadowBlur = 16;
    ctx.fillStyle = '#afffe5';
    ctx.beginPath();
    ctx.moveTo(18, 0);
    ctx.lineTo(-11, 12);
    ctx.lineTo(-6, 0);
    ctx.lineTo(-11, -12);
    ctx.closePath();
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.fillStyle = '#102c39';
    ctx.fillRect(0, -2, 7, 4);
    ctx.fillStyle = '#45d5ff';
    ctx.fillRect(-13, -2, 5, 4);
    ctx.restore();
  }

  enemy(e, time) {
    const ctx = this.ctx;
    const r = e.radius;
    ctx.save();
    ctx.translate(e.x, e.y);
    if (e.age < 0.45) {
      ctx.strokeStyle = e.data.color;
      ctx.globalAlpha = 0.45 + e.age;
      ctx.lineWidth = 2;
      ring(ctx, 0, 0, r + (0.45 - e.age) * 38);
      ctx.restore();
      return;
    }
    if (e.windup > 0) {
      ctx.save();
      ctx.rotate(e.heading);
      ctx.setLineDash([8, 6]);
      ctx.strokeStyle = '#ffae73';
      ctx.lineWidth = 2;
      line(ctx, 0, 0, 155, 0);
      ctx.restore();
    }
    ctx.rotate(e.angle);
    ctx.strokeStyle = e.data.color;
    ctx.fillStyle = e.flash > 0 ? e.data.color : '#121420';
    ctx.lineWidth = 2;
    const sides = { drone: 4, mite: 3, sentry: 6, ram: 3, tank: 8, weaver: 5, core: 6 }[e.type];
    polygon(ctx, r, sides);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = e.data.color;
    ctx.fillRect(1, -2, r * 0.58, 4);
    if (e.type === 'core') {
      ctx.rotate(time * 0.7);
      ctx.setLineDash([10, 5]);
      ring(ctx, 0, 0, r + 10);
      polygon(ctx, r * 0.52, 6);
      ctx.stroke();
    }
    ctx.restore();
    if (e.hp < e.maxHp && e.type !== 'core') {
      ctx.fillStyle = '#080d15';
      ctx.fillRect(e.x - r, e.y + r + 5, r * 2, 3);
      ctx.fillStyle = e.data.color;
      ctx.fillRect(e.x - r, e.y + r + 5, r * 2 * e.hp / e.maxHp, 3);
    }
  }
}
