import { duration, shots, effects } from './edit.mjs';

const W = 1920, H = 1080;
const ink = '#15203a', muted = '#4c5977', paper = '#f7f8ff';
const colors = ['#58b89a', '#579ff0', '#796be7', '#e978a0'];
const nearWhite = '#fbfcff';
const serif = 'Instrument Serif', sans = 'Instrument Sans';
const canvas = document.querySelector('canvas');
const c = canvas.getContext('2d', { alpha: false });
const manifest = await fetch('./assets.json').then(response => response.json());
const assets = Object.fromEntries(await Promise.all(Object.entries(manifest.images).map(async ([id, item]) => {
  const img = new Image();
  img.src = item.file;
  await img.decode();
  return [id, img];
})));
await Promise.all([
  document.fonts.load(`400 100px "${serif}"`),
  document.fonts.load(`italic 100px "${serif}"`),
  document.fonts.load(`600 32px "${sans}"`),
  document.fonts.load(`700 32px "${sans}"`),
]);

const clamp = x => Math.max(0, Math.min(1, x));
const mix = (a, b, x) => a + (b - a) * x;
const smooth = x => { x = clamp(x); return x * x * (3 - 2 * x); };
const out = x => 1 - (1 - clamp(x)) ** 3;
const at = (t, start, span) => (t - start) / span;
const move = (t, start, span) => smooth(at(t, start, span));

function rect(x, y, w, h, fill, radius = 0, border) {
  c.beginPath();
  c.roundRect(x, y, w, h, radius);
  if (fill) { c.fillStyle = fill; c.fill(); }
  if (border) { c.lineWidth = 1.6; c.strokeStyle = border; c.stroke(); }
}
function line(x, y, xx, yy, color, width = 1) {
  c.beginPath(); c.moveTo(x, y); c.lineTo(xx, yy);
  c.strokeStyle = color; c.lineWidth = width; c.stroke();
}
function circle(x, y, r, color, stroke, width = 1) {
  c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2);
  if (color) { c.fillStyle = color; c.fill(); }
  if (stroke) { c.strokeStyle = stroke; c.lineWidth = width; c.stroke(); }
}
function label(value, x, y, { size = 28, family = sans, weight = 600, italic = false, color = ink, align = 'left', tracking = 0 } = {}) {
  c.save();
  c.font = `${italic ? 'italic ' : ''}${weight} ${size}px "${family}"`;
  c.textBaseline = 'alphabetic';
  c.textAlign = align;
  c.letterSpacing = `${tracking}px`;
  c.fillStyle = color;
  c.fillText(value, x, y);
  c.restore();
}
function title(value, x, y, options = {}) {
  label(value, x, y, { size: 132, family: serif, weight: 400, ...options });
}
function opacity(alpha, draw) {
  if (alpha <= 0) return;
  c.save(); c.globalAlpha *= alpha; draw(); c.restore();
}
function reveal(t, start, span, draw, distance = 45) {
  const p = out(at(t, start, span));
  opacity(p, () => {
    c.translate(0, (1 - p) * distance);
    draw();
  });
}
function background(base, glows = []) {
  rect(0, 0, W, H, base);
  for (const [x, y, r, color] of glows) {
    const gradient = c.createRadialGradient(x, y, 0, x, y, r);
    gradient.addColorStop(0, color);
    gradient.addColorStop(1, color.slice(0, 7) + '00');
    rect(0, 0, W, H, gradient);
  }
}
function orbit(x, y, radius, color) {
  for (const scale of [1, 1.22, 1.44]) circle(x, y, radius * scale, null, color, 1.3);
}
function panel(x, y, w, h, radius, fill = 'white', border = '#ffffffaa', shadow = '#2031572b') {
  c.save();
  c.shadowColor = shadow; c.shadowBlur = 42; c.shadowOffsetY = 22;
  rect(x, y, w, h, fill, radius, border);
  c.restore();
}
function clip(x, y, w, h, radius, draw) {
  c.save();
  c.beginPath(); c.roundRect(x, y, w, h, radius); c.clip();
  draw();
  c.restore();
}
function picture(id, x, y, w, h, fit = 'width') {
  const img = assets[id];
  let scale = w / img.width;
  if (fit === 'contain') scale = Math.min(scale, h / img.height);
  if (fit === 'cover') scale = Math.max(scale, h / img.height);
  c.drawImage(img, x + (w - img.width * scale) / 2, y, img.width * scale, img.height * scale);
  return scale;
}
function phone(id, x, y, w, h, sourceY = 0) {
  panel(x, y, w, h, 66, '#16223b', '#ffffff80', '#141f4a46');
  rect(x + 3, y + 3, w - 6, h - 6, '#283651', 62, '#7584a5');
  const margin = 12;
  clip(x + margin, y + margin, w - margin * 2, h - margin * 2, 54, () => {
    rect(x + margin, y + margin, w - margin * 2, h - margin * 2, paper);
    picture(id, x + margin, y + margin - sourceY, w - margin * 2, h - margin * 2);
  });
}
function mark(x, y, size, alpha = 1) {
  opacity(alpha, () => c.drawImage(assets.mark, x - size / 2, y - size / 2, size, size));
}

const icons = [
  'M-26 1h12l6-14L2 15l7-14h17',
  'M0-12C-8-19-21-18-25-16v29c8-3 17-3 25 3 8-6 17-6 25-3v-29c-4-2-17-3-25 4v28',
  'M-17-20h26a7 7 0 0 1 7 7v33h-29a7 7 0 0 1-7-7v-23a6 6 0 0 1 6-6 M-15 10h31 M-9-9h13',
  'M-19 0l12 12 24-26',
];
function glyph(index, x, y, color = ink, scale = 1) {
  c.save(); c.translate(x, y); c.scale(scale, scale);
  c.strokeStyle = color; c.lineCap = 'round'; c.lineJoin = 'round'; c.lineWidth = 2.7;
  c.stroke(new Path2D(icons[index]));
  c.restore();
}

function notification(x, y, w, angle, alpha, i) {
  opacity(alpha, () => {
    c.translate(x, y); c.rotate(angle);
    rect(-w / 2, -43, w, 86, '#283658', 22, '#879ac44f');
    circle(-w / 2 + 44, 0, 21, colors[i % 4]);
    circle(-w / 2 + 44, 0, 9, '#e9f1ff54');
    rect(-w / 2 + 80, -14, w * .40, 7, '#b2bfdcaa', 4);
    rect(-w / 2 + 80, 8, w * .28, 6, '#8292b668', 3);
    circle(w / 2 - 30, -13, 5, '#f58bae');
  });
}
function opener(t) {
  background('#10192e', [[1020, 520, 1020, '#293657bc'], [240, 930, 660, '#51408078']]);
  opacity(1 - move(t, 1.28, .95), () => orbit(960, 533, 235 + 25 * t, '#a0b5ed15'));
  const cards = [[407, 262, 328, -.16], [871, 238, 350, .12], [1426, 288, 374, -.09],
    [551, 541, 418, .08], [1106, 500, 420, -.11], [1550, 605, 335, .17],
    [347, 783, 344, -.11], [816, 804, 409, .13], [1269, 770, 385, -.12]];
  cards.forEach(([x, y, w, r], i) => {
    const enter = out(at(t, .06 + i * .119, .39));
    const exit = move(t, 1.47 + i * .044, .73);
    notification(mix(x, x + (x - 960) * .19, exit), y + (1 - enter) * 54 - 60 * exit, w,
      r + (1 - enter) * .12, enter * (1 - exit), i);
  });
  reveal(t, 1.76, .79, () => title('Your time', 960, 493, { align: 'center', size: 168, color: '#fbfaff' }));
  reveal(t, 2.04, .78, () => title('deserves better.', 960, 665, { align: 'center', size: 169, italic: true, color: '#dce4ff' }));
  opacity(move(t, 2.42, .7), () => line(918, 737, 1002, 737, '#a4b5e6', 2));
  opacity(move(t, 4.67, .33), () => rect(0, 0, W, H, '#f1effd'));
}
function petal(i, x, y, size, t) {
  const src = assets.mark, half = src.width / 2;
  const sideX = i % 2 === 0 ? -1 : 1;
  const sideY = i < 2 ? -1 : 1;
  const p = out(at(t, .10 + i * .11, 1.18));
  opacity(p, () => {
    c.translate(x + sideX * (1 - p) * 385, y + sideY * (1 - p) * 230);
    c.rotate(sideX * sideY * (1 - p) * .47);
    c.scale(mix(.64, 1, p), mix(.64, 1, p));
    const piece = size / 2;
    c.drawImage(src, (i % 2) * half, Math.floor(i / 2) * half, half, half,
      sideX < 0 ? -piece : 0, sideY < 0 ? -piece : 0, piece, piece);
  });
}
function introduction(t) {
  background('#f1effd', [[960, 410, 625, '#ffffffef'], [1475, 192, 760, '#b7d6fa72'], [440, 890, 690, '#ecbee462']]);
  orbit(960, 470, 236 + 7 * Math.sin(t * 1.5), '#8e8ed720');
  const offset = mix(475, 416, move(t, 1.2, 1));
  colors.forEach((_, i) => petal(i, 960, offset, 244, t));
  reveal(t, 1.16, .81, () => title('Meet Bloom.', 960, 720, { align: 'center', size: 168 }));
  reveal(t, 1.54, .69, () => label('MAKE TIME FOR WHAT MATTERS', 960, 800, {
    align: 'center', size: 20, tracking: 4, color: muted,
  }));
}
function screenTime(t) {
  background('#eaf1ff', [[1470, 500, 783, '#b9cdfb98'], [255, 289, 750, '#ffffffef']]);
  orbit(1327, 560, 371, '#7693d32a');
  reveal(t, .08, .64, () => label('FOCUS & SCREEN TIME', 142, 325, { color: muted, size: 23, tracking: 4 }));
  reveal(t, .17, .76, () => title('Take back', 130, 505, { size: 167 }));
  reveal(t, .32, .76, () => title('your time.', 130, 671, { size: 171, italic: true }));
  reveal(t, .54, .75, () => {
    label('Choose which apps to block.', 145, 772, { size: 30, color: muted });
    label('See your screen-time credits.', 145, 816, { size: 30, color: muted });
  });
  const left = out(at(t, .05, .89));
  const right = out(at(t, .47, .96));
  opacity(right, () => {
    c.translate((1 - right) * 135 + 10 * Math.sin(t * .55), (1 - right) * 110);
    phone('home', 1447, 231, 404, 874);
  });
  opacity(left, () => {
    c.translate((1 - left) * 80, (1 - left) * 150 + 8 * Math.sin(t * .65));
    phone('focus', 975, 107, 496, 1085);
  });
}
function pointer(x, y, alpha, click) {
  opacity(alpha, () => {
    if (click > 0 && click < 1) {
      opacity(1 - click, () => circle(x, y, 12 + click * 35, null, '#316bf0', 3));
    }
    c.translate(x, y);
    const shape = new Path2D('M0 0 L4 29 L12 21 L20 33 L25 30 L17 18 L29 17 Z');
    c.strokeStyle = 'white'; c.lineWidth = 4; c.lineJoin = 'round'; c.stroke(shape);
    c.fillStyle = '#1c2948'; c.fill(shape);
  });
}
function pillar(t, shot) {
  const { index, headline, copy, tint, id } = shot;
  const accent = colors[index];
  background(tint, [[1590, 830, 950, accent + '70'], [340, 300, 820, '#ffffffec']]);
  orbit(1430, 638, 402, accent + '48');
  reveal(t, .10, .62, () => {
    rect(131, 249, 72, 72, accent + '44', 23, '#ffffffb0');
    glyph(index, 167, 285, ink, .83);
  });
  reveal(t, .17, .71, () => title(headline, 123, 534, { size: 207 }));
  reveal(t, .38, .76, () => label(copy, 138, 617, { color: muted, size: 35 }));
  reveal(t, .51, .75, () => colors.forEach((color, i) => {
    rect(140 + i * 48, 696, i === index ? 36 : 24, 6, color + (i === index ? 'ff' : '58'), 3);
  }));
  const p = out(at(t, .03, .74));
  const action = manifest.actions[id];
  const cue = effects.find(event => event.id === id).time - shot.start;
  const change = action ? move(t, cue + .045, .13) : 0;
  const asset = action && change >= 1 ? action.after : id;

  opacity(p, () => {
    c.translate((1 - p) * 150 - 10 * move(t, 1.6, 2.2), (1 - p) * 95 - 21 * move(t, 1.1, 2.8));
    const x = 840, y = 150, w = 960, h = 830;
    panel(x, y, w, h, 39);
    clip(x + 2, y + 2, w - 4, h - 4, 37, () => {
      rect(x, y, w, h, '#f6f8ff');
      picture(asset, x + 2, y + 2, w - 4, h - 4);
      if (action && change > 0 && change < 1) {
        opacity(change, () => picture(action.after, x + 2, y + 2, w - 4, h - 4));
      }
      const fade = c.createLinearGradient(0, y + h - 125, 0, y + h);
      fade.addColorStop(0, '#f6f8ff00');
      fade.addColorStop(1, '#f6f8ff');
      rect(x, y + h - 125, w, 125, fade);
    });
    if (action) {
      const px = x + 2 + action.x * (w - 4);
      const py = y + 2 + action.y * (w - 4);
      const glide = move(t, cue - .72, .69);
      const visibility = move(t, cue - .79, .22) * (1 - move(t, cue + .47, .3));
      pointer(px + (1 - glide) * 117, py + (1 - glide) * 135, visibility, at(t, cue, .43));
    } else {
      const glow = move(t, cue - .2, .4) * (1 - move(t, cue + .33, .65));
      opacity(glow, () => rect(x + 7, y + 7, w - 14, h - 14, null, 32, accent));
    }
  });
}
function crossDevice(t) {
  background('#e9edff', [[1140, 600, 800, '#bccbfbad'], [300, 130, 785, '#ffffffdc'], [1740, 840, 658, '#dec0f380']]);
  orbit(1110, 670, 330, '#637ec52f');
  reveal(t, .12, .64, () => title('Your growth.', 960, 196, { size: 110, align: 'center' }));
  reveal(t, .38, .69, () => title('Across your devices.', 960, 305, { size: 111, align: 'center', italic: true }));
  const desk = out(at(t, .38, 1.04)), mobile = out(at(t, 1.01, .94));
  opacity(desk, () => {
    c.translate(mix(-167, 35, desk) - 31 * move(t, 2.8, 5.7), (1 - desk) * 110);
    const x = 270, y = 369, w = 1190, h = 657;
    panel(x, y, w, h, 38, '#1c2944', '#8095bf', '#24335e53');
    clip(x + 15, y + 15, w - 30, h - 31, 24, () => {
      rect(x + 15, y + 15, w - 30, h - 31, paper);
      picture('wide', x + 15, y + 15, w - 30, h - 31);
    });
    rect(x - 54, y + h - 13, w + 108, 18, '#687a9f', [4, 4, 17, 17], '#8295b8');
    rect(x + (w - 172) / 2, y + h - 13, 172, 6, '#334564', [0, 0, 5, 5]);
  });
  opacity(mobile, () => {
    c.translate((1 - mobile) * 145 - 23 * move(t, 3.0, 5.9), (1 - mobile) * 150 - 11 * move(t, 3, 6));
    phone('mobile', 1330, 385, 314, 686);
  });
}
function website(t) {
  background('#181f39', [[1045, 468, 1010, '#3e4c7ca8'], [499, 960, 650, '#5e468166']]);
  const entry = out(at(t, .0, .68));
  const source = manifest.site;
  const border = move(t, 5.96, .45);
  opacity(entry, () => {
    const x = mix(120, 83, entry) + 14 * border, y = mix(125, 76, entry);
    const w = 1754 - 28 * border, h = 929;
    panel(x, y, w, h, 35, '#eef2fc', '#8499c1', '#080e2459');
    for (const [i, color] of ['#f08ca4', '#f0c38a', '#83c9b4'].entries()) {
      circle(x + 37 + 25 * i, y + 29, 6, color);
    }
    rect(x + w / 2 - 152, y + 13, 304, 31, '#e0e7f5', 13);
    label('bloombeyond.app', x + w / 2, y + 35, { align: 'center', size: 18, color: '#3c4c6b' });
    const scale = (w - 8) / assets.site.width;
    const scroll = source.scroll * move(t, 1.35, 3.78);
    clip(x + 4, y + 55, w - 8, h - 59, [0, 0, 31, 31], () => {
      rect(x + 4, y + 55, w - 8, h - 59, paper);
      picture('site', x + 4, y + 55 - scroll * scale, w - 8, h - 59);
    });
  });
  opacity(move(t, 6.57, .43), () => rect(0, 0, W, H, '#f1effd'));
}
function closing(t) {
  const settled = Math.min(2, t);
  background('#f1effd', [[970, 416, 715, '#ffffffec'], [1580, 215, 730, '#bddefb95'], [370, 933, 680, '#f5c8e68d']]);
  orbit(960, 486, 355, '#9381d520');
  const p = out(at(settled, .05, .8));
  mark(960, mix(310, 252, p), mix(107, 153, p), p);
  reveal(settled, .32, .71, () => title('Less distraction.', 960, 507, { size: 136, align: 'center' }));
  reveal(settled, .56, .74, () => title('More growth.', 960, 649, { size: 142, align: 'center', italic: true }));
  reveal(settled, 1.45, .55, () => {
    rect(754, 754, 412, 74, '#192443', 37);
    label('bloombeyond.app', 960, 801, { size: 31, color: nearWhite, align: 'center' });
  }, 17);
}
const drawById = { opener, introduction, screenTime, crossDevice, website, closing };
function draw(seconds) {
  const t = Math.max(0, Math.min(duration - .00001, seconds));
  const shot = shots.findLast(entry => t >= entry.start);
  const sceneTime = t - shot.start;
  if ('index' in shot) pillar(sceneTime, shot);
  else drawById[shot.id](sceneTime);
}

window.renderFrames = (times, format = 'image/jpeg') => times.map(time => {
  draw(time);
  return canvas.toDataURL(format, .965).split(',')[1];
});
window.bloomReady = true;
const time = new URL(location).searchParams.get('t');
draw(time === null ? 0 : Number(time));
if (new URL(location).searchParams.has('play')) {
  const start = performance.now();
  const animate = now => {
    draw(((now - start) / 1000) % duration);
    requestAnimationFrame(animate);
  };
  requestAnimationFrame(animate);
}
