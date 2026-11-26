'use strict';

// 1. SETTINGS: change these numbers to invent your own version of the game.
const TEAMS = [
  'Cosmic Comets', 'Thunder Dragons', 'Neon Ninjas', 'Rocket Raccoons',
  'Lava Lizards', 'Turbo Tigers', 'Moon Mavericks', 'Electric Eagles',
  'Dunking Dinosaurs', 'Rainbow Rockets'
];
const COURT = { left: 70, right: 1030, top: 65, bottom: 555 };
const HOOPS = [{ x: 115, y: 310 }, { x: 985, y: 310 }];
const QUARTER_SECONDS = 4 * 60;
const TOTAL_QUARTERS = 4;
const PLAYER_SPEED = 235;
const canvas = document.querySelector('#court');
const pen = canvas.getContext('2d');
const ui = (id) => document.getElementById(id);
const keys = new Set();
let players = [];
let controlled = 0;
let ball = null;
let scores = [0, 0];
let timeLeft = QUARTER_SECONDS;
let quarter = 1;
let playing = false;
let paused = false;
let charge = 0;
let charging = false;
let possessionTime = 0;
let stealCooldown = 0;
let messageTime = 0;
let previousTime = 0;

TEAMS.forEach((name, index) => ui('team').add(new Option(name, index)));

// 2. HELPERS: small jobs with names that explain what they do.
function distance(a, b) { return Math.hypot(a.x - b.x, a.y - b.y); }
function clamp(value, minimum, maximum) { return Math.max(minimum, Math.min(maximum, value)); }
function announce(message) { ui('announcement').textContent = message; messageTime = 3; }
function moveToward(player, target, speed, seconds) {
  const length = distance(player, target);
  const travel = length > 2 ? Math.min(length, speed * seconds) : 0;
  player.stride = (player.stride || 0) + travel * .16;
  player.running = travel > 0;
  if (travel > 0) player.facing = target.x >= player.x ? 1 : -1;
  if (length > 2) {
    player.x += (target.x - player.x) / length * Math.min(length, speed * seconds);
    player.y += (target.y - player.y) / length * Math.min(length, speed * seconds);
  }
  player.x = clamp(player.x, COURT.left + 18, COURT.right - 18);
  player.y = clamp(player.y, COURT.top + 18, COURT.bottom - 18);
}
function giveBall(index) {
  ball = { owner: index };
  possessionTime = 0;
  charging = false;
  charge = 0;
  if (players[index].team === 0) controlled = index;
  stealCooldown = 1.2;
}
function resetPositions(team) {
  players = [
    { x: 510, y: 310, team: 0 }, { x: 640, y: 170, team: 0 }, { x: 640, y: 450, team: 0 },
    { x: 770, y: 310, team: 1 }, { x: 840, y: 185, team: 1 }, { x: 840, y: 435, team: 1 }
  ];
  if (team === 1) players.forEach((player) => { player.x = 1100 - player.x; });
  giveBall(team === 0 ? 0 : 3);
  controlled = 0;
}
function startGame() {
  const selected = Number(ui('team').value);
  ui('home-name').textContent = TEAMS[selected];
  ui('away-name').textContent = TEAMS[(selected + 1 + Math.floor(Math.random() * 9)) % 10];
  scores = [0, 0]; quarter = 1; timeLeft = QUARTER_SECONDS; paused = false; playing = true;
  keys.clear(); resetPositions(0); ui('menu').hidden = true;
  ui('pause').textContent = 'Pause';
  announce('You’re the player with the ring. Attack the RIGHT hoop!');
}
function togglePause() {
  if (!playing) return;
  paused = !paused;
  keys.clear(); charging = false; charge = 0;
  ui('pause').textContent = paused ? 'Resume' : 'Pause';
  announce(paused ? 'Paused — press P or Resume to keep playing.' : 'Back to the game!');
}

// 3. ACTIONS: passing and shooting both put the ball into the air.
function passBall() {
  if (!playing || paused || ball.owner !== controlled) return;
  const passer = players[controlled];
  const teammates = players.map((player, index) => ({ ...player, index }))
    .filter((player) => player.team === 0 && player.index !== controlled);
  // Prefer a teammate in the direction you are pressing; otherwise pass forward.
  const aim = { x: Number(keys.has('ArrowRight')) - Number(keys.has('ArrowLeft')), y: Number(keys.has('ArrowDown')) - Number(keys.has('ArrowUp')) };
  if (aim.x === 0 && aim.y === 0) aim.x = 1;
  teammates.sort((a, b) => ((b.x - passer.x) * aim.x + (b.y - passer.y) * aim.y) - ((a.x - passer.x) * aim.x + (a.y - passer.y) * aim.y));
  const receiver = teammates[0];
  ball = { x: passer.x, y: passer.y, startX: passer.x, startY: passer.y, target: receiver.index, progress: 0, duration: .32, kind: 'pass' };
  charging = false; charge = 0;
  announce('Nice pass!');
}
function shotChance(shooter, power) {
  const hoop = HOOPS[shooter.team === 0 ? 1 : 0];
  const range = distance(shooter, hoop);
  const defenderNearby = players.some((player) => player.team !== shooter.team && distance(player, shooter) < 56);
  // Both teams use the same odds; the entire green zone (62–82%) is ideal.
  const timingError = Math.max(0, Math.abs(power - .72) - .10);
  const accuracy = .85 - timingError * .8
    - Math.max(0, range - 120) / 1000
    - (defenderNearby ? .12 : 0);
  return clamp(accuracy, .12, .85);
}
function shoot(index, power) {
  const shooter = players[index];
  const hoop = HOOPS[shooter.team === 0 ? 1 : 0];
  const range = distance(shooter, hoop);
  ball = {
    x: shooter.x, y: shooter.y, startX: shooter.x, startY: shooter.y,
    endX: hoop.x, endY: hoop.y, progress: 0, duration: .9, kind: 'shot',
    team: shooter.team, made: Math.random() < shotChance(shooter, power), points: range > 265 ? 3 : 2
  };
  charging = false; charge = 0;
  if (shooter.team === 0) announce(Math.abs(power - .72) < .1 ? 'Great release!' : 'Shot’s up!');
}

// 4. COMPUTER PLAYERS: teammates spread out; defenders follow the attack.
function updatePlayers(seconds) {
  const owner = ball.owner;
  const attackTeam = owner !== undefined ? players[owner].team : ball.team;
  players.forEach((player, index) => {
    if (index === controlled) {
      const dx = Number(keys.has('ArrowRight')) - Number(keys.has('ArrowLeft'));
      const dy = Number(keys.has('ArrowDown')) - Number(keys.has('ArrowUp'));
      const length = Math.hypot(dx, dy) || 1;
      moveToward(player, { x: player.x + dx / length * 100, y: player.y + dy / length * 100 }, charging ? 125 : PLAYER_SPEED, seconds);
      return;
    }
    if (owner === index) {
      const target = { x: HOOPS[0].x + 90, y: 310 + Math.sin(possessionTime * 1.8) * 85 };
      moveToward(player, target, 148, seconds);
      if (distance(player, HOOPS[0]) < 185 && possessionTime > 2) shoot(index, .35 + Math.random() * .6);
    } else if (player.team === attackTeam) {
      const direction = player.team === 0 ? 1 : -1;
      const carrier = players[owner] || { x: 550 };
      moveToward(player, { x: clamp(carrier.x + direction * 125, 200, 900), y: index % 3 === 1 ? 160 : 460 }, 155, seconds);
    } else {
      const opponent = players[player.team === 1 ? index - 3 : index + 3];
      const ownHoop = HOOPS[player.team === 0 ? 0 : 1];
      const target = { x: opponent.x * .78 + ownHoop.x * .22, y: opponent.y * .85 + 310 * .15 };
      moveToward(player, target, 148, seconds);
    }
  });
  // Touch the computer ball carrier to steal. A cooldown prevents instant steals back.
  if (ball.owner !== undefined && stealCooldown <= 0) {
    const carrier = players[ball.owner];
    const thief = players.findIndex((player, index) => player.team !== carrier.team && distance(player, carrier) < 30 && (player.team === 1 || index === controlled));
    if (thief !== -1) { giveBall(thief); announce(players[thief].team === 0 ? 'You stole the ball!' : 'They stole it! Get it back!'); }
  }
}
function updateBall(seconds) {
  if (ball.owner !== undefined) return;
  ball.progress = Math.min(1, ball.progress + seconds / ball.duration);
  const target = ball.kind === 'pass' ? players[ball.target] : { x: ball.endX, y: ball.endY };
  ball.x = ball.startX + (target.x - ball.startX) * ball.progress;
  ball.y = ball.startY + (target.y - ball.startY) * ball.progress;
  if (ball.progress < 1) return;
  if (ball.kind === 'pass') { giveBall(ball.target); return; }
  if (ball.kind === 'shot' && !ball.made) {
    // A miss hits the rim, then bounces onto the court before a rebound.
    const bounceDirection = ball.team === 0 ? -1 : 1;
    ball = {
      ...ball, kind: 'rebound', startX: ball.x, startY: ball.y,
      endX: clamp(ball.x + bounceDirection * (55 + Math.random() * 90), COURT.left + 20, COURT.right - 20),
      endY: clamp(ball.y + (Math.random() - .5) * 200, COURT.top + 20, COURT.bottom - 20),
      progress: 0, duration: .65
    };
    announce('Off the rim! Go get the rebound!');
    return;
  }
  const team = ball.team;
  if (ball.made) {
    scores[team] += ball.points;
    announce(team === 0 ? `${ball.points === 3 ? 'THREE POINTER' : 'BUCKET'}! +${ball.points} 🏀` : 'Their shot is good. Your ball!');
    resetPositions(1 - team);
  } else {
    // Rebounds go to the nearest player, so moving under the basket matters.
    let nearest = 0;
    players.forEach((player, index) => { if (distance(player, ball) < distance(players[nearest], ball)) nearest = index; });
    giveBall(nearest);
    announce(players[nearest].team === 0 ? 'Rebound! You’ve got another chance.' : 'They got the rebound. Play defense!');
  }
}
// The score carries over, but each new quarter gets a fresh clock and tip-off.
function endQuarter() {
  if (quarter === TOTAL_QUARTERS) {
    finishGame();
    return;
  }
  quarter += 1;
  timeLeft = QUARTER_SECONDS;
  keys.clear();
  resetPositions((quarter - 1) % 2);
  paused = true;
  ui('pause').textContent = 'Start quarter';
  announce(`Quarter ${quarter} is next! Press P or Start quarter to play.`);
}
function finishGame() {
  playing = false; charging = false; charge = 0; keys.clear();
  const result = scores[0] === scores[1] ? 'A tie! What a game!' : scores[0] > scores[1] ? 'You win! Court legend!' : 'Good game! Try a rematch?';
  ui('menu').querySelector('h1').textContent = result;
  ui('menu').querySelector('p').textContent = `${ui('home-name').textContent} ${scores[0]} — ${scores[1]} ${ui('away-name').textContent}`;
  ui('start').textContent = 'Play again'; ui('menu').hidden = false;
  announce(result);
}

// 5. DRAWING: the court uses shapes, just like drawing on graph paper.
function line(x1, y1, x2, y2) { pen.beginPath(); pen.moveTo(x1, y1); pen.lineTo(x2, y2); pen.stroke(); }
function circle(x, y, radius, fill) { pen.beginPath(); pen.arc(x, y, radius, 0, Math.PI * 2); if (fill) { pen.fillStyle = fill; pen.fill(); } else pen.stroke(); }
function drawCourt() {
  pen.fillStyle = '#23434a'; pen.fillRect(0, 0, 1100, 620);
  // Seats and spectators surround the wood floor.
  for (let x = 45; x < 1080; x += 28) {
    circle(x, 22, 6, ['#e7c17c', '#71a3a7', '#d57359'][Math.floor(x / 28) % 3]);
    circle(x, 598, 6, ['#71a3a7', '#d57359', '#e7c17c'][Math.floor(x / 28) % 3]);
  }
  pen.fillStyle = '#d7a76c'; pen.fillRect(70, 65, 960, 490);
  for (let x = 70; x < 1030; x += 48) {
    pen.fillStyle = Math.floor(x / 48) % 2 ? '#dbae77' : '#d3a169'; pen.fillRect(x, 65, 48, 490);
    pen.strokeStyle = '#89603b22'; pen.lineWidth = 1; line(x, 65, x, 555);
  }
  pen.fillStyle = '#bf8052'; pen.fillRect(70, 215, 160, 190); pen.fillRect(870, 215, 160, 190);
  pen.strokeStyle = '#fff2d5'; pen.lineWidth = 3;
  pen.strokeRect(70, 65, 960, 490); line(550, 65, 550, 555); circle(550, 310, 72);
  pen.strokeRect(70, 215, 160, 190); pen.strokeRect(870, 215, 160, 190); circle(230, 310, 62); circle(870, 310, 62);
  pen.beginPath(); pen.arc(115, 310, 265, -Math.PI / 2, Math.PI / 2); pen.stroke();
  pen.beginPath(); pen.arc(985, 310, 265, Math.PI / 2, Math.PI * 1.5); pen.stroke();
  pen.save(); pen.translate(550, 310); pen.rotate(-Math.PI / 2); pen.fillStyle = '#9e714b44'; pen.font = '900 36px Trebuchet MS'; pen.textAlign = 'center'; pen.fillText('BASKETBALL BASH', 0, 12); pen.restore();
  HOOPS.forEach((hoop, index) => {
    pen.strokeStyle = '#173840'; pen.lineWidth = 7; line(index === 0 ? 91 : 1009, 278, index === 0 ? 91 : 1009, 342);
    pen.strokeStyle = '#fff'; pen.lineWidth = 3; line(index === 0 ? 94 : 1006, 278, index === 0 ? 94 : 1006, 342);
    pen.strokeStyle = '#f56332'; pen.lineWidth = 4; circle(hoop.x, hoop.y, 14);
    pen.strokeStyle = '#fff9'; pen.lineWidth = 1; circle(hoop.x, hoop.y, 10);
  });
  pen.fillStyle = '#a8d4d8'; pen.font = 'bold 13px Trebuchet MS'; pen.textAlign = 'center'; pen.fillText('BASH ARENA', 550, 46);
}
function drawPlayer(player, index) {
  const home = player.team === 0;
  const skin = ['#b97c55', '#704631', '#dfaa80', '#925d40', '#c38b65', '#603c2c'][index];
  const facing = player.facing || (home ? 1 : -1);
  const step = player.running ? Math.sin(player.stride || 0) : 0;
  const carrying = ball.owner === index;
  const shooting = carrying && charging && index === controlled;
  const bob = player.running ? Math.abs(step) * 1.3 : 0;
  const jersey = home ? '#ed7930' : '#36a8bd';
  const trim = home ? '#ffe3b1' : '#d5f7fa';
  pen.save(); pen.translate(player.x, player.y);
  pen.fillStyle = '#17232c40';
  pen.beginPath(); pen.ellipse(3, 17, 20, 7, 0, 0, Math.PI * 2); pen.fill();
  if (index === controlled) {
    pen.strokeStyle = '#b0ffce'; pen.lineWidth = 3;
    pen.beginPath(); pen.ellipse(0, 10, 25, 15, 0, 0, Math.PI * 2); pen.stroke();
    pen.fillStyle = '#153b33'; pen.font = 'bold 11px Trebuchet MS'; pen.textAlign = 'center'; pen.fillText('jonah', 0, -47);
  }
  pen.translate(0, -bob);
  pen.lineCap = 'round'; pen.lineJoin = 'round';
  // Bent limbs have a dark edge and a lit center for volume at game scale.
  function limb(points, width, color) {
    pen.beginPath(); pen.moveTo(points[0][0], points[0][1]);
    points.slice(1).forEach(([x, y]) => pen.lineTo(x, y));
    pen.strokeStyle = '#352c2b'; pen.lineWidth = width + 1.5; pen.stroke();
    pen.strokeStyle = color; pen.lineWidth = width; pen.stroke();
  }
  function shape(points, color) {
    pen.beginPath(); pen.moveTo(points[0][0], points[0][1]);
    points.slice(1).forEach(([x, y]) => pen.lineTo(x, y));
    pen.closePath(); pen.fillStyle = color; pen.fill();
  }
  // Knees, socks and basketball shoes follow opposite phases of the stride.
  [-1, 1].forEach((side) => {
    const swing = side * step;
    const kneeX = side * 6 + swing * 3;
    const footX = side * 7 + swing * 5;
    const footY = 17 - Math.max(0, swing) * 5;
    limb([[side * 5, 0], [kneeX, 9], [footX, footY - 3]], 5.5, skin);
    limb([[footX, footY - 4], [footX, footY]], 5, '#f0eee5');
    limb([[footX - 1, footY + 1], [footX + facing * 5, footY + 2]], 5.5, '#202c3b');
    pen.strokeStyle = '#dfe6e7'; pen.lineWidth = 1.3;
    line(footX - 2, footY + 4, footX + facing * 5, footY + 4);
  });
  const armSwing = step * 4;
  [-1, 1].forEach((side) => {
    const raised = shooting || (carrying && side === facing);
    const handY = shooting ? -35 : raised ? -5 : -3 + side * armSwing;
    const handX = shooting ? side * 9 : side * (raised ? 20 : 14);
    limb([[side * 10, -23], [side * 16, raised ? -22 : -12 - side * armSwing], [handX, handY]], 5.5, skin);
    circle(handX, handY, 3.3, skin);
  });
  const fabric = pen.createLinearGradient(-11, 0, 12, 0);
  fabric.addColorStop(0, home ? '#a94720' : '#1c667c');
  fabric.addColorStop(.4, jersey); fabric.addColorStop(.7, jersey);
  fabric.addColorStop(1, home ? '#ca5824' : '#247c91');
  shape([[-9, -4], [9, -4], [11, 5], [2, 6], [0, 0], [-2, 6], [-11, 5]], fabric);
  pen.strokeStyle = trim; pen.lineWidth = 1.5; line(-10, 4, -3, 5); line(3, 5, 10, 4);
  shape([[-5, -28], [-11, -24], [-9, -14], [-8, -4], [8, -4], [9, -14], [11, -24], [5, -28]], fabric);
  pen.strokeStyle = trim; pen.lineWidth = 2;
  line(-10, -24, -8, -17); line(10, -24, 8, -17);
  pen.beginPath(); pen.arc(0, -28, 5, 0, Math.PI); pen.stroke();
  pen.strokeStyle = '#ffffff25'; pen.lineWidth = 1; line(-6, -15, -5, -7);
  pen.fillStyle = trim; pen.font = 'bold 10px Arial'; pen.textAlign = 'center';
  pen.fillText(String(index % 3 + 1), 0, -10);
  limb([[0, -28], [0, -31]], 6, skin);
  circle(-6, -35, 2, skin); circle(6, -35, 2, skin);
  const face = pen.createLinearGradient(-6, -38, 6, -31);
  face.addColorStop(0, skin); face.addColorStop(1, '#523526');
  pen.fillStyle = face; pen.beginPath(); pen.ellipse(0, -36, 6.5, 8, -.08 * facing, 0, Math.PI * 2); pen.fill();
  pen.fillStyle = '#25211f';
  pen.beginPath(); pen.ellipse(0, -40, 6.5, index % 3 === 1 ? 5 : 3.5, 0, Math.PI, Math.PI * 2); pen.fill();
  if (index % 3 === 1) {
    [-4, 0, 4].forEach((x) => circle(x, -43, 2.8, '#25211f'));
  }
  pen.fillStyle = '#251f1b'; pen.fillRect(-3.7, -37, 1.4, 1.2); pen.fillRect(2.2, -37, 1.4, 1.2);
  pen.strokeStyle = '#edc09a88'; pen.lineWidth = 1; line(facing, -36, facing * 2, -33.5);
  pen.strokeStyle = '#422b24'; line(-1.5, -31.5, 2, -31.5);
  pen.restore();
}
function drawBall() {
  let x, y, height = 0;
  if (ball.owner !== undefined) { const owner = players[ball.owner]; x = owner.x + (owner.team === 0 ? 20 : -20); y = owner.y + 5 + Math.sin(performance.now() / 95) * 4; }
  else { x = ball.x; y = ball.y; height = Math.sin(ball.progress * Math.PI) * (ball.kind === 'shot' ? 95 : ball.kind === 'rebound' ? 40 : 18); }
  circle(x, y + 8, 7, '#0003'); circle(x, y - height, 9, '#ee7829');
  pen.strokeStyle = '#733d21'; pen.lineWidth = 1.5; circle(x, y - height, 9); line(x - 8, y - height, x + 8, y - height); line(x, y - height - 8, x, y - height + 8);
}

// 6. GAME LOOP: update the world, draw it, and ask for the next frame.
function frame(timestamp) {
  const seconds = Math.min((timestamp - previousTime) / 1000 || 0, .04);
  previousTime = timestamp;
  if (playing && !paused) {
    timeLeft = Math.max(0, timeLeft - seconds); possessionTime += seconds; stealCooldown -= seconds; messageTime -= seconds;
    if (charging && ball.owner === controlled) charge = Math.min(1, charge + seconds / 1.15);
    updatePlayers(seconds); updateBall(seconds);
    if (ball.owner !== undefined && players[ball.owner].team === 1) {
      // When defending, automatically select your player nearest the ball.
      const carrier = players[ball.owner];
      controlled = [0, 1, 2].reduce((best, index) => distance(players[index], carrier) < distance(players[best], carrier) ? index : best, 0);
    }
    if (messageTime <= 0) ui('announcement').textContent = ball.owner !== undefined && players[ball.owner].team === 1 ? 'Defense! Move into the ball carrier to steal.' : 'Attack right • Hold Space, then release in the green!';
    if (timeLeft <= 0) endQuarter();
  }
  drawCourt();
  // Draw the far side first so nearer athletes overlap naturally.
  players.map((player, index) => ({ player, index }))
    .sort((a, b) => a.player.y - b.player.y)
    .forEach(({ player, index }) => drawPlayer(player, index));
  drawBall();
  if (paused) { pen.fillStyle = '#102431a0'; pen.fillRect(0, 0, 1100, 620); pen.fillStyle = '#fff'; pen.font = 'bold 50px Trebuchet MS'; pen.textAlign = 'center'; pen.fillText('PAUSED', 550, 310); }
  ui('home-score').textContent = scores[0]; ui('away-score').textContent = scores[1];
  const displayedSeconds = Math.ceil(timeLeft);
  ui('clock').textContent = `${Math.floor(displayedSeconds / 60)}:${String(displayedSeconds % 60).padStart(2, '0')}`;
  ui('period').textContent = playing ? `QUARTER ${quarter} OF ${TOTAL_QUARTERS}${paused ? ' · PAUSED' : ''}` : timeLeft === 0 ? 'FINAL' : '4 QUARTERS · 4 MIN EACH';
  ui('power').style.width = `${charge * 100}%`;
  requestAnimationFrame(frame);
}

// 7. INPUT: keyboard and touch buttons call the same game actions.
function press(code) {
  if (code === 'KeyP') { togglePause(); return; }
  if (!playing || paused) return;
  keys.add(code);
  if (code === 'Enter') passBall();
  if (code === 'Space' && ball.owner === controlled && !charging) { charging = true; charge = 0; }
}
function release(code) {
  keys.delete(code);
  if (code === 'Space' && charging && playing && !paused && ball.owner === controlled) shoot(controlled, charge);
}
window.addEventListener('keydown', (event) => {
  if (event.target.closest('select, button, input') && (event.code === 'Enter' || event.code === 'Space')) return;
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'Enter', 'KeyP'].includes(event.code)) {
    if (playing) event.preventDefault();
    if (!event.repeat) press(event.code);
  }
});
window.addEventListener('keyup', (event) => release(event.code));
window.addEventListener('blur', () => { if (playing && !paused) togglePause(); });
document.addEventListener('visibilitychange', () => { if (document.hidden && playing && !paused) togglePause(); });
ui('start').addEventListener('click', () => { startGame(); ui('start').blur(); });
ui('pause').addEventListener('click', () => { togglePause(); ui('pause').blur(); });
document.querySelectorAll('[data-key]').forEach((button) => {
  button.addEventListener('pointerdown', (event) => { event.preventDefault(); button.setPointerCapture(event.pointerId); press(button.dataset.key); });
  button.addEventListener('pointerup', () => release(button.dataset.key));
  button.addEventListener('pointercancel', () => release(button.dataset.key));
});
resetPositions(0);
requestAnimationFrame(frame);
