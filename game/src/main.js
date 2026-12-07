// Boot and the one loop: input is read every frame, the world advances in fixed 1/60 s steps
// (several in a slow frame, none in a fast one), and the renderer paints what is there. The
// game moves between four screens: title (a live demo match runs behind the banner), play,
// paused and full time.
//
// ?seed=N fixes the AI's few coin flips. ?shot=start|play|end (with &seed=N) stages that
// scene instead of running the loop, paints it twice and sets window.__shotReady.
import { BEST_KEY, STEP } from './config.js';
import { createRandom } from './random.js';
import { createWorld, EVENT_GOAL_AWAY, EVENT_GOAL_HOME, EVENT_KICK, EVENT_OVER } from './world.js';
import { ACTION_CONFIRM, ACTION_PASS, ACTION_PAUSE, ACTION_TACKLE, createInput } from './input.js';
import { createRenderer, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { createAudio } from './audio.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped, not replayed. */
const MAX_FRAME = 0.25;
const CHARGE_SECONDS = 0.9; // holding shoot this long is a full-power shot

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(createRandom(seed));
const renderer = createRenderer(canvas);
const audio = createAudio();

function readBest() {
  try {
    return window.localStorage.getItem(BEST_KEY) ?? '';
  } catch {
    return '';
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, value);
  } catch {
    // Storage can be off (private windows): the last score then lasts this visit only.
  }
}

function runShot(name) {
  const scene = stageShot(name, world);
  let painted = 0;
  function paint() {
    renderer.draw(world.state, scene.screen, scene.best, scene.cup);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let screen = SCREEN_TITLE;
  let best = readBest();
  // The Sunset Cup: a session tally of match wins, kept in memory only. It
  // survives rematches (startMatch never touches it) and each finished match
  // adds exactly one win, guarded by cupCounted below.
  const cup = { home: 0, away: 0 };
  let cupCounted = false;
  let accumulator = 0;
  let last = performance.now();
  let charge = 0; // 0..1 while the shoot button is held with the captain on the ball
  let wasShootHeld = false;
  let pending = { pass: false, tackle: false, shoot: null };

  function announce(message) {
    status.textContent = message;
  }

  function startMatch() {
    world.reset();
    cupCounted = false; // a fresh match has not added its win to the cup yet
    accumulator = 0;
    charge = 0;
    pending = { pass: false, tackle: false, shoot: null };
    screen = SCREEN_PLAY;
    audio.unlock();
    audio.whistle(0.4);
    announce('Kick off. Sunset Strikers attack the right goal. Two minutes.');
  }

  function endMatch() {
    screen = SCREEN_OVER;
    const [home, away] = world.state.score;
    // The cup tally rises exactly once per finished match: the first time
    // this match reaches full time. A draw adds nothing.
    if (!cupCounted) {
      cupCounted = true;
      if (home > away) cup.home += 1;
      else if (away > home) cup.away += 1;
    }
    best = `${home} – ${away}`;
    saveBest(best);
    audio.fullTime();
    announce(`Full time. Sunset Strikers ${home}, Harbour City ${away}.`);
  }

  function react(events) {
    if (events & EVENT_OVER) {
      endMatch();
      return;
    }
    if (events & (EVENT_GOAL_HOME | EVENT_GOAL_AWAY)) {
      const [home, away] = world.state.score;
      if (events & EVENT_GOAL_HOME) {
        audio.goal();
        announce(`Goal! Sunset Strikers ${home}, Harbour City ${away}.`);
      } else {
        audio.groan();
        announce(`Goal for Harbour City. Sunset Strikers ${home}, Harbour City ${away}.`);
      }
    } else if (events & EVENT_KICK) audio.kick(0.5);
  }

  function handleActions() {
    const actions = input.takeActions();
    if (actions & ACTION_CONFIRM && (screen === SCREEN_TITLE || screen === SCREEN_OVER)) startMatch();
    else if (actions & ACTION_PAUSE && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    } else if (actions & (ACTION_PAUSE | ACTION_CONFIRM) && screen === SCREEN_PAUSED) {
      screen = SCREEN_PLAY;
      announce('Playing.');
    }
    if (screen === SCREEN_PLAY) {
      if (actions & ACTION_PASS) pending.pass = true;
      if (actions & ACTION_TACKLE) pending.tackle = true;
    }
  }

  function buildControl(dt) {
    const vector = input.vector();
    const held = input.shootHeld();
    const captain = world.captain;
    if (held && world.state.ball.owner === captain && screen === SCREEN_PLAY) {
      charge = Math.min(1, charge + dt / CHARGE_SECONDS);
    } else if (!held) {
      if (wasShootHeld && charge > 0 && world.state.ball.owner === captain && screen === SCREEN_PLAY) {
        const gk = world.state.players[5];
        pending.shoot = {
          power: 0.25 + 0.75 * charge,
          aimY: world.state.ball.y + vector.y * 64 + (vector.y === 0 ? (gk.y <= world.state.ball.y ? 40 : -40) : 0),
        };
      }
      charge = 0;
    }
    wasShootHeld = held;
    world.state.chargeDisplay = world.state.ball.owner === captain ? charge : 0;
    return {
      mx: vector.x,
      my: vector.y,
      sprint: input.sprint(),
      pass: pending.pass,
      tackle: pending.tackle,
      shoot: pending.shoot,
    };
  }

  function step() {
    if (screen === SCREEN_TITLE) {
      world.step(STEP, null, true); // the demo match behind the banner
      return;
    }
    const control = buildControl(STEP);
    const events = world.step(STEP, control, false);
    pending = { pass: false, tackle: false, shoot: null };
    react(events);
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleActions();
    if (screen === SCREEN_TITLE || screen === SCREEN_PLAY) {
      while (accumulator >= STEP && (screen === SCREEN_TITLE || screen === SCREEN_PLAY)) {
        step();
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
      world.state.chargeDisplay = 0;
    }
    renderer.draw(world.state, screen, best, cup);
  }

  // Leaving the tab pauses a running match rather than letting it play out unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  announce('Sunset Strikers. Press Space or click to kick off.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
