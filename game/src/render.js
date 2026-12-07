// Drawing only: the match state and the current screen in, pixels out. The 1280x720 field is
// scaled to fit the window and centred. The pitch sits in a sunset backdrop — a banded sky, a
// low sun and crowd stands behind each goal — and the scoreboard (score and clock) is painted
// on every screen, so any frame of the game reads as a football match at a glance.
import { BALL, FIELD, FONT, MATCH_SECONDS, PALETTE, PITCH, PLAYER, TEAM_FULL, TEAM_NAME } from './config.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

const CENTRE_X = (PITCH.left + PITCH.right) / 2;
const CENTRE_Y = (PITCH.top + PITCH.bottom) / 2;

function clockText(timeLeft) {
  const total = Math.max(0, Math.ceil(timeLeft));
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;
}

export function createRenderer(canvas) {
  const context = canvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0 };

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    const width = Math.round(window.innerWidth * ratio);
    const height = Math.round(window.innerHeight * ratio);
    canvas.width = width;
    canvas.height = height;
    view.scale = Math.min(width / FIELD.width, height / FIELD.height);
    view.x = (width - FIELD.width * view.scale) / 2;
    view.y = (height - FIELD.height * view.scale) / 2;
  }

  const fonts = new Map();
  function text(value, x, y, size, color, align, weight = '') {
    const key = `${weight}${size}`;
    if (!fonts.has(key)) fonts.set(key, `${weight} ${size}px ${FONT}`);
    context.font = fonts.get(key);
    context.fillStyle = color;
    context.textAlign = align;
    context.fillText(value, x, y);
  }

  function roundRect(x, y, w, h, r) {
    context.beginPath();
    context.moveTo(x + r, y);
    context.arcTo(x + w, y, x + w, y + h, r);
    context.arcTo(x + w, y + h, x, y + h, r);
    context.arcTo(x, y + h, x, y, r);
    context.arcTo(x, y, x + w, y, r);
    context.closePath();
  }

  // ---- backdrop and pitch ---------------------------------------------------

  function drawBackdrop() {
    const bands = [PALETTE.skyTop, PALETTE.skyMid, PALETTE.skyLow];
    const bandH = FIELD.height / bands.length;
    for (let i = 0; i < bands.length; i += 1) {
      context.fillStyle = bands[i];
      context.fillRect(0, i * bandH, FIELD.width, bandH + 1);
    }
    // The low sun, centred behind the halfway line.
    context.fillStyle = PALETTE.sun;
    context.beginPath();
    context.arc(CENTRE_X, PITCH.top - 26, 40, 0, Math.PI * 2);
    context.fill();
    // Crowd stands: deterministic dotted rows in the margins around the pitch.
    const dots = [PALETTE.crowdA, PALETTE.crowdB, PALETTE.crowdC];
    for (let y = 8; y < PITCH.top - 44; y += 11) {
      for (let x = 6; x < FIELD.width - 6; x += 11) {
        const n = ((x * 31 + y * 57) % 89) / 89;
        context.fillStyle = dots[Math.floor(n * 3) % 3];
        context.fillRect(x, y, 6, 6);
      }
    }
    for (const sideX of [6, FIELD.width - 46]) {
      for (let y = PITCH.top; y < PITCH.bottom - 8; y += 11) {
        for (let x = sideX; x < sideX + 40; x += 11) {
          const n = ((x * 17 + y * 41) % 83) / 83;
          context.fillStyle = dots[Math.floor(n * 3) % 3];
          context.fillRect(x, y, 6, 6);
        }
      }
    }
  }

  function drawGoal(lineX, dir) {
    // The net box behind the line, then the posts.
    const x0 = dir < 0 ? lineX - PITCH.goalDepth : lineX;
    context.fillStyle = 'rgba(255,255,255,0.14)';
    context.fillRect(x0, CENTRE_Y - PITCH.goalHalf, PITCH.goalDepth, PITCH.goalHalf * 2);
    context.strokeStyle = 'rgba(255,255,255,0.45)';
    context.lineWidth = 1;
    for (let gx = 0; gx <= PITCH.goalDepth; gx += 7) {
      context.beginPath();
      context.moveTo(x0 + gx, CENTRE_Y - PITCH.goalHalf);
      context.lineTo(x0 + gx, CENTRE_Y + PITCH.goalHalf);
      context.stroke();
    }
    for (let gy = -PITCH.goalHalf; gy <= PITCH.goalHalf; gy += 9) {
      context.beginPath();
      context.moveTo(x0, CENTRE_Y + gy);
      context.lineTo(x0 + PITCH.goalDepth, CENTRE_Y + gy);
      context.stroke();
    }
    context.fillStyle = PALETTE.line;
    context.beginPath();
    context.arc(lineX, CENTRE_Y - PITCH.goalHalf, 5, 0, Math.PI * 2);
    context.arc(lineX, CENTRE_Y + PITCH.goalHalf, 5, 0, Math.PI * 2);
    context.fill();
    context.fillRect(dir < 0 ? lineX - 4 : lineX, CENTRE_Y - PITCH.goalHalf, 4, PITCH.goalHalf * 2);
  }

  function drawPitch() {
    // Surround and turf, with mow stripes across the width.
    context.fillStyle = PALETTE.pitchEdge;
    context.fillRect(PITCH.left - 18, PITCH.top - 18, PITCH.right - PITCH.left + 36, PITCH.bottom - PITCH.top + 36);
    const stripes = 14;
    const sw = (PITCH.right - PITCH.left) / stripes;
    for (let i = 0; i < stripes; i += 1) {
      context.fillStyle = i % 2 === 0 ? PALETTE.pitchA : PALETTE.pitchB;
      context.fillRect(PITCH.left + i * sw, PITCH.top, sw + 1, PITCH.bottom - PITCH.top);
    }
    drawGoal(PITCH.left, -1);
    drawGoal(PITCH.right, 1);

    context.strokeStyle = PALETTE.line;
    context.lineWidth = 3;
    context.strokeRect(PITCH.left, PITCH.top, PITCH.right - PITCH.left, PITCH.bottom - PITCH.top);
    context.beginPath();
    context.moveTo(CENTRE_X, PITCH.top);
    context.lineTo(CENTRE_X, PITCH.bottom);
    context.stroke();
    context.beginPath();
    context.arc(CENTRE_X, CENTRE_Y, 76, 0, Math.PI * 2);
    context.stroke();
    context.fillStyle = PALETTE.line;
    context.beginPath();
    context.arc(CENTRE_X, CENTRE_Y, 4, 0, Math.PI * 2);
    context.fill();
    // Boxes: penalty (150 deep, 330 tall) and six-yard (54 deep, 196 tall), at both ends.
    for (const dir of [-1, 1]) {
      const lineX = dir < 0 ? PITCH.left : PITCH.right;
      context.strokeRect(dir < 0 ? lineX : lineX - 150, CENTRE_Y - 165, 150, 330);
      context.strokeRect(dir < 0 ? lineX : lineX - 54, CENTRE_Y - 98, 54, 196);
      context.beginPath();
      context.arc(lineX + dir * -104, CENTRE_Y, 4, 0, Math.PI * 2);
      context.fill();
    }
  }

  // ---- actors -----------------------------------------------------------------

  function jerseyOf(p) {
    if (p.role === 'GK') return p.team === 0 ? PALETTE.keeperHome : PALETTE.keeperAway;
    return p.team === 0 ? PALETTE.home : PALETTE.away;
  }
  function trimOf(p) {
    if (p.role === 'GK') return '#263238';
    return p.team === 0 ? PALETTE.homeDark : PALETTE.awayDark;
  }

  function drawPlayer(p, bounce, bob) {
    const speed = Math.hypot(p.vx, p.vy);
    const moving = speed > 24;
    const sprinting = speed > PLAYER.speed * 1.12;
    // The run cycle is a function of the world alone: the phase advances with the
    // ground a player has covered (position projected on a fixed diagonal) plus a
    // per-player offset, so any still frame catches every runner at a different
    // beat of the stride — deterministic, with no wall clock and no randomness.
    const phase = (p.x + p.y) * 0.085 + p.index * 1.93 + p.team * 0.7;
    const swing = moving ? Math.sin(phase) : 0;
    const strideBob = moving ? Math.abs(Math.sin(phase)) * 1.7 : 0;
    const lean = moving ? Math.min(1, speed / PLAYER.sprint) * 2.2 : 0;
    const radius = p.role === 'GK' ? PLAYER.radius * 1.16 : PLAYER.radius;
    const cx = p.x + p.faceX * lean;
    const y = p.y - bounce - strideBob;

    // Sprint streaks: three pale speed lines trailing behind a player at full pace.
    if (sprinting) {
      const ux = p.vx / speed;
      const uy = p.vy / speed;
      context.strokeStyle = 'rgba(255,255,255,0.26)';
      context.lineWidth = 2;
      for (const off of [-7, 0, 7]) {
        const len = 16 + speed * 0.05 + (off === 0 ? 8 : 0);
        context.beginPath();
        context.moveTo(p.x - uy * off - ux * (PLAYER.radius + 2), p.y + ux * off - uy * (PLAYER.radius + 2));
        context.lineTo(p.x - uy * off - ux * (PLAYER.radius + 2 + len), p.y + ux * off - uy * (PLAYER.radius + 2 + len));
        context.stroke();
      }
    }

    context.fillStyle = 'rgba(0,0,0,0.25)';
    context.beginPath();
    context.ellipse(p.x, p.y + PLAYER.radius - 2, PLAYER.radius * 0.95, 5, 0, 0, Math.PI * 2);
    context.fill();

    // Boots: a pair of dark feet at the body's flanks, stepping alternately along
    // the facing line with the run cycle, drawn under the disc so their tips read
    // as legs mid-stride at the silhouette's edge.
    if (moving) {
      context.fillStyle = '#20242a';
      const perpX = -p.faceY;
      const perpY = p.faceX;
      const facingAngle = Math.atan2(p.faceY, p.faceX);
      for (const s of [1, -1]) {
        const along = -swing * s * 6.5;
        context.beginPath();
        context.ellipse(
          cx + perpX * (PLAYER.radius - 2) * s + p.faceX * along,
          y + perpY * (PLAYER.radius - 2) * s + p.faceY * along,
          5, 3.6, facingAngle, 0, Math.PI * 2,
        );
        context.fill();
      }
    }

    // Body: jersey disc with a darker shorts band, then the head. Keepers wear a
    // slightly larger block so the last line reads bigger than the outfielders.
    context.fillStyle = jerseyOf(p);
    context.beginPath();
    context.arc(cx, y, radius, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = trimOf(p);
    context.beginPath();
    context.arc(cx, y, radius, Math.PI * 0.15, Math.PI * 0.85);
    context.lineTo(cx, y);
    context.closePath();
    context.fill();
    context.fillStyle = PALETTE.skin;
    context.beginPath();
    context.arc(cx, y - 4, 6.5, 0, Math.PI * 2);
    context.fill();

    // The keeper's gloves: two pale mitts ahead of the body, flanking the facing line.
    if (p.role === 'GK') {
      context.fillStyle = '#f7f7f2';
      const perpX = -p.faceY;
      const perpY = p.faceX;
      for (const s of [1, -1]) {
        context.beginPath();
        context.arc(
          cx + p.faceX * radius * 0.5 + perpX * radius * 0.92 * s,
          y + p.faceY * radius * 0.5 + perpY * radius * 0.92 * s,
          4.4, 0, Math.PI * 2,
        );
        context.fill();
      }
    }

    // The shirt number, low on the chest under the head: white with a dark rim so
    // it reads on every kit (orange, blue, purple, yellow) in a still frame.
    const number = String(p.index + 1);
    context.font = `bold 11px ${FONT}`;
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    context.lineWidth = 3;
    context.strokeStyle = 'rgba(18,14,22,0.7)';
    context.strokeText(number, cx, y + 7.5);
    context.fillStyle = '#ffffff';
    context.fillText(number, cx, y + 7.5);

    // A facing tick, starting at the disc's rim so it never crosses the number:
    // a player's direction (and the ball carrier's) reads at a glance.
    context.strokeStyle = 'rgba(255,255,255,0.85)';
    context.lineWidth = 2.5;
    context.beginPath();
    context.moveTo(cx + p.faceX * (radius - 1), y + p.faceY * (radius - 1));
    context.lineTo(cx + p.faceX * (radius + 6), y + p.faceY * (radius + 6));
    context.stroke();

    if (p.human) {
      context.strokeStyle = PALETTE.accent;
      context.lineWidth = 2.5;
      context.beginPath();
      context.arc(p.x, y, PLAYER.radius + 4.5, 0, Math.PI * 2);
      context.stroke();
      context.fillStyle = PALETTE.accent;
      context.beginPath();
      context.moveTo(p.x - 6, y - PLAYER.radius - 13 + bob);
      context.lineTo(p.x + 6, y - PLAYER.radius - 13 + bob);
      context.lineTo(p.x, y - PLAYER.radius - 5 + bob);
      context.closePath();
      context.fill();
      // Stamina: always on show above the captain (stacked over the charge
      // bar), a framed bar big enough to read in a 1280x720 still. The fill
      // colour follows what is left: green while there is plenty, amber when
      // it runs low, red when he is spent.
      const stamina = Math.max(0, Math.min(1, p.stamina));
      const barW = 46;
      const barH = 7;
      const barX = p.x - barW / 2 - 2;
      const barY = y - PLAYER.radius - 41;
      context.fillStyle = 'rgba(10,12,16,0.92)';
      context.fillRect(barX, barY, barW + 4, barH + 4);
      context.fillStyle = 'rgba(255,255,255,0.22)';
      context.fillRect(barX + 2, barY + 2, barW, barH);
      context.fillStyle = stamina > 0.5 ? PALETTE.stamina : stamina > 0.25 ? '#ffb300' : '#ff5252';
      context.fillRect(barX + 2, barY + 2, barW * stamina, barH);
    }
  }

  function drawBall(ball) {
    const speed = Math.hypot(ball.vx, ball.vy);
    // A fast free ball drags a short comet behind it — a streak line plus three
    // fading ghosts laid out purely from the ball's current velocity — so a still
    // frame of a shot or a long pass still shows the ball travelling.
    if (!ball.owner && speed > 300) {
      const ux = ball.vx / speed;
      const uy = ball.vy / speed;
      const reach = Math.min(64, speed * 0.075);
      context.strokeStyle = 'rgba(255,255,255,0.18)';
      context.lineWidth = 3;
      context.beginPath();
      context.moveTo(ball.x - ux * BALL.radius, ball.y - uy * BALL.radius);
      context.lineTo(ball.x - ux * reach, ball.y - uy * reach);
      context.stroke();
      const ghosts = [[0.028, 0.32], [0.056, 0.2], [0.084, 0.1]];
      for (const [t, alpha] of ghosts) {
        context.fillStyle = `rgba(255,255,255,${alpha})`;
        context.beginPath();
        context.arc(ball.x - ball.vx * t, ball.y - ball.vy * t, BALL.radius * (1 - t * 2.4), 0, Math.PI * 2);
        context.fill();
      }
    }
    context.fillStyle = 'rgba(0,0,0,0.28)';
    context.beginPath();
    context.ellipse(ball.x, ball.y + BALL.radius - 1, BALL.radius * 0.95, 4, 0, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = PALETTE.ball;
    context.beginPath();
    context.arc(ball.x, ball.y, BALL.radius, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = PALETTE.ballSpot;
    context.beginPath();
    context.arc(ball.x, ball.y, 3.4, 0, Math.PI * 2);
    context.arc(ball.x - 5, ball.y - 4, 2.2, 0, Math.PI * 2);
    context.arc(ball.x + 5, ball.y + 4, 2.2, 0, Math.PI * 2);
    context.fill();
    if (ball.owner) {
      context.strokeStyle = 'rgba(255,255,255,0.75)';
      context.lineWidth = 2;
      context.beginPath();
      context.arc(ball.x, ball.y, BALL.radius + 4, 0, Math.PI * 2);
      context.stroke();
    }
  }

  // ---- scoreboard, overlays, panels --------------------------------------------

  function drawScoreboard(state) {
    const w = 430;
    const x = CENTRE_X - w / 2;
    const y = 14;
    context.fillStyle = PALETTE.panel;
    roundRect(x, y, w, 62, 10);
    context.fill();
    context.strokeStyle = PALETTE.panelEdge;
    context.lineWidth = 2;
    roundRect(x, y, w, 62, 10);
    context.stroke();
    context.textBaseline = 'middle';
    // Team chips and names.
    context.fillStyle = PALETTE.home;
    context.fillRect(x + 16, y + 19, 22, 22);
    text(TEAM_NAME[0], x + 48, y + 31, 24, PALETTE.text, 'left', 'bold');
    context.fillStyle = PALETTE.away;
    context.fillRect(x + w - 38, y + 19, 22, 22);
    text(TEAM_NAME[1], x + w - 48, y + 31, 24, PALETTE.text, 'right', 'bold');
    // The score, then the clock under it.
    text(`${state.score[0]} – ${state.score[1]}`, CENTRE_X - 52, y + 31, 32, PALETTE.text, 'center', 'bold');
    const urgent = state.phase === 'play' && state.timeLeft <= 10.5;
    text(clockText(state.timeLeft), CENTRE_X + 62, y + 31, 30, urgent ? '#ff5252' : PALETTE.accent, 'center', 'bold');
  }

  function drawCharge(state) {
    const charge = state.chargeDisplay;
    if (charge <= 0) return;
    const captain = state.players.find((p) => p.human);
    if (!captain) return;
    const w = 46;
    context.fillStyle = 'rgba(0,0,0,0.5)';
    context.fillRect(captain.x - w / 2, captain.y - PLAYER.radius - 26, w, 6);
    context.fillStyle = PALETTE.charge;
    context.fillRect(captain.x - w / 2, captain.y - PLAYER.radius - 26, w * Math.min(1, charge), 6);
  }

  function drawGoalBanner(state) {
    const team = state.lastScorer;
    context.fillStyle = 'rgba(24, 8, 20, 0.45)';
    context.fillRect(0, CENTRE_Y - 92, FIELD.width, 184);
    context.textBaseline = 'middle';
    text('GOAL!', CENTRE_X, CENTRE_Y - 26, 84, PALETTE.accent, 'center', 'bold');
    text(
      team === 0 ? `${TEAM_FULL[0]} score!` : `${TEAM_FULL[1]} score.`,
      CENTRE_X,
      CENTRE_Y + 42,
      30,
      PALETTE.text,
      'center',
      'bold',
    );
  }

  function drawPanel(title, lines, prompt, titleSize = 52) {
    const w = 640;
    const h = 150 + lines.length * 36 + 66;
    const x = CENTRE_X - w / 2;
    const y = CENTRE_Y - h / 2;
    context.fillStyle = PALETTE.panel;
    roundRect(x, y, w, h, 14);
    context.fill();
    context.strokeStyle = PALETTE.panelEdge;
    context.lineWidth = 2;
    roundRect(x, y, w, h, 14);
    context.stroke();
    context.textBaseline = 'alphabetic';
    text(title, CENTRE_X, y + 84, titleSize, PALETTE.accent, 'center', 'bold');
    for (let i = 0; i < lines.length; i += 1) {
      text(lines[i], CENTRE_X, y + 138 + i * 36, 23, PALETTE.text, 'center');
    }
    if (prompt) text(prompt, CENTRE_X, y + h - 28, 24, PALETTE.accent, 'center', 'bold');
  }

  function possessionLine(state) {
    const total = state.possession[0] + state.possession[1];
    const home = total > 0 ? Math.round((state.possession[0] / total) * 100) : 50;
    return `Possession  ${home}% – ${100 - home}%`;
  }

  /** Paint one frame: the scene, then the scoreboard, then the screen's overlay. */
  function draw(state, screen, best, cup = { home: 0, away: 0 }) {
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.fillStyle = PALETTE.backdrop;
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.setTransform(view.scale, 0, 0, view.scale, view.x, view.y);

    drawBackdrop();
    drawPitch();
    // The human marker's bob comes from the match clock, not the wall clock, so staged
    // screenshot frames are repeatable.
    const bob = Math.sin((MATCH_SECONDS - state.timeLeft) * 3.6) * 3;
    for (const p of state.players) {
      const bounce = state.phase === 'celebrate' && p.team === state.lastScorer ? Math.abs(Math.sin(state.celebrateT * 9 + p.index)) * 7 : 0;
      drawPlayer(p, bounce, bob);
    }
    drawBall(state.ball);
    drawCharge(state);
    drawScoreboard(state);

    if (state.phase === 'celebrate' && screen === SCREEN_PLAY) drawGoalBanner(state);

    if (screen === SCREEN_TITLE) {
      // A banner across the top and the controls along the bottom: the match stays visible.
      context.fillStyle = PALETTE.panel;
      context.fillRect(0, 84, FIELD.width, 104);
      context.textBaseline = 'middle';
      text('SUNSET STRIKERS', CENTRE_X, 124, 54, PALETTE.accent, 'center', 'bold');
      text('Five-a-side at golden hour — two minutes, winner takes the evening.', CENTRE_X, 166, 22, PALETTE.text, 'center');
      context.fillStyle = PALETTE.panel;
      context.fillRect(0, FIELD.height - 58, FIELD.width, 58);
      context.textBaseline = 'middle';
      text('Move WASD / arrows · Sprint Shift · Pass J · Shoot: hold & release Space · Tackle L', CENTRE_X, FIELD.height - 45, 19, PALETTE.text, 'center');
      text(`SUNSET CUP · You ${cup.home} — ${cup.away} CPU`, CENTRE_X, FIELD.height - 27, 18, PALETTE.accent, 'center', 'bold');
      text(best ? `Last match: ${best} — press Space or click to play` : 'Press Space or click to kick off', CENTRE_X, FIELD.height - 10, 19, PALETTE.accent, 'center', 'bold');
    } else if (screen === SCREEN_PAUSED) {
      drawPanel('Paused', ['The match will wait for you.'], 'Press P to resume');
    } else if (screen === SCREEN_OVER) {
      const [home, away] = state.score;
      const verdict = home > away ? 'You win!' : home < away ? 'Harbour City win.' : "It's a draw.";
      drawPanel('FULL TIME', [
        `${TEAM_FULL[0]}  ${home} – ${away}  ${TEAM_FULL[1]}`,
        verdict,
        `Shots  ${state.shots[0]} – ${state.shots[1]}`,
        possessionLine(state),
        `Played ${MATCH_SECONDS} seconds, end to end.`,
        `SUNSET CUP — You ${cup.home} — ${cup.away} CPU`,
        cup.home > cup.away ? `Cup leaders: ${TEAM_FULL[0]}` : cup.away > cup.home ? `Cup leaders: ${TEAM_FULL[1]}` : 'Cup level',
      ], 'Press Space or click to play again', 46);
    }
  }

  resize();
  window.addEventListener('resize', resize);
  return { draw };
}
