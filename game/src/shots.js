// The screenshot scenes behind ?shot=start|play|end. Each one runs the real match forward
// from a fresh world with a fixed seed: start freezes the kickoff under the title banner,
// play runs the autopilot to the first clear action frame after half a minute, and
// end plays the whole two minutes out to the full-time screen with its stats. The same seed
// always gives the same frames.
import { PLAYER, STEP } from './config.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

const PLAY_SCAN_FROM = 30; // seconds of autopilot play before the action-frame scan starts
const END_MAX_STEPS = 20000; // 120 s of play plus goal celebrations, with room to spare

/** Steer the home captain the way a keen beginner would: chase, dribble, shoot in range. */
function pilotControl(state) {
  const control = { mx: 0, my: 0, sprint: false, pass: false, tackle: false, shoot: null };
  const me = state.players.find((p) => p.human);
  const ball = state.ball;
  if (!me || state.phase !== 'play') return control;

  const toward = (tx, ty, sprint) => {
    const dx = tx - me.x;
    const dy = ty - me.y;
    const d = Math.hypot(dx, dy);
    if (d > 4) {
      control.mx = dx / d;
      control.my = dy / d;
      control.sprint = sprint && d > 90;
    }
  };

  if (ball.owner === me) {
    // Dribble at the right-hand goal, veering away from the nearest marker.
    // Sprint the whole dribble: at jogging pace the CPU presser (full sprint)
    // ran the captain down and took the ball before he ever got a shot off,
    // which is how the home side finished whole matches with zero shots.
    let ty = ball.y;
    let nearest = null;
    let nearestD = Infinity;
    for (const o of state.players) {
      if (o.team === me.team) continue;
      const d = Math.hypot(o.x - me.x, o.y - me.y);
      if (d < nearestD) {
        nearestD = d;
        nearest = o;
      }
    }
    if (nearest && nearestD < 70) ty += me.y <= nearest.y ? -85 : 85;
    toward(1216, ty, true);
    const goalDist = Math.hypot(1216 - me.x, 392 - me.y);
    if (me.holdT > 0.35) {
      const gk = state.players[5]; // the away keeper
      const aimY = 392 + (gk.y <= 392 ? 1 : -1) * 58;
      // No more spray-and-hope: the captain only pulls the trigger inside
      // 280px, once the ball has settled on his boot (holdT > 0.55), and with
      // no defender standing in the lane ahead of him toward the aim point.
      // A marker on his shoulder does not count as blocking the lane; one
      // planted in the corridor ahead does, and then he keeps dribbling.
      const laneClear = () => {
        const dx = 1216 - me.x;
        const dy = aimY - me.y;
        const len2 = dx * dx + dy * dy;
        for (const o of state.players) {
          if (o.team === me.team || o.role === 'GK') continue;
          let t = ((o.x - me.x) * dx + (o.y - me.y) * dy) / len2;
          if (t < 0.12 || t > 1) continue;
          t = Math.max(0, Math.min(1, t));
          if (Math.hypot(o.x - (me.x + dx * t), o.y - (me.y + dy * t)) < 34) return false;
        }
        return true;
      };
      if (goalDist < 280 && me.holdT > 0.55 && laneClear()) {
        control.shoot = { power: 0.6 + 0.35 * (1 - goalDist / 280), aimY };
      } else if (nearest && nearestD < 52) control.pass = true;
    }
  } else if (ball.owner && ball.owner.team === me.team) {
    // A team-mate has it: offer an option well ahead of the ball.
    toward(Math.min(1196, ball.x + 170), ball.y + (me.index % 2 === 0 ? -70 : 70), false);
  } else if (ball.owner) {
    // Their ball: close the carrier down and tackle in range.
    toward(ball.owner.x, ball.owner.y, true);
    if (Math.hypot(ball.owner.x - me.x, ball.owner.y - me.y) < 40) control.tackle = true;
  } else {
    toward(ball.x, ball.y, true);
  }
  return control;
}

/**
 * A frame that reads as movement in a still: the home captain sprinting while
 * he owns the ball (past the renderer's sprint-streak threshold), or a free
 * ball travelling well past the renderer's comet-trail threshold.
 */
function isActionFrame(state) {
  if (state.phase !== 'play') return false;
  const ball = state.ball;
  if (!ball.owner) return Math.hypot(ball.vx, ball.vy) > 420;
  if (ball.owner.human) {
    return Math.hypot(ball.owner.vx, ball.owner.vy) > PLAYER.speed * 1.12;
  }
  return false;
}

/**
 * Set `world` to the named scene (start, play or end; any other name is start) and return the
 * screen to draw over it, the best score to show and the Sunset Cup tally for the scene.
 * Every scene is a fresh session, so the tally starts at 0-0; the end scene plays one
 * whole match out, so its tally is exactly that match's result — the winner leads the
 * cup 1-0, and a draw leaves it 0-0. Nothing is invented.
 */
export function stageShot(name, world) {
  world.reset();
  if (name !== 'play' && name !== 'end') {
    // A breath of demo play so the kickoff formation sits naturally, then the title.
    for (let i = 0; i < 0.6 / STEP; i += 1) world.step(STEP, null, true);
    return { screen: SCREEN_TITLE, best: '', cup: { home: 0, away: 0 } };
  }
  if (name === 'play') {
    // Freeze on the first clear action frame at or after the scan mark, so
    // the still shows movement instead of wherever a fixed run happened to
    // stop. The scan reads only the stepped world, so the chosen frame is
    // the same on every run.
    const scanFrom = Math.round(PLAY_SCAN_FROM / STEP);
    for (let i = 0; i < END_MAX_STEPS; i += 1) {
      world.step(STEP, pilotControl(world.state), false);
      if (world.state.phase === 'over') break;
      if (i >= scanFrom && isActionFrame(world.state)) break;
    }
    return { screen: SCREEN_PLAY, best: '', cup: { home: 0, away: 0 } };
  }
  for (let i = 0; i < END_MAX_STEPS; i += 1) {
    world.step(STEP, pilotControl(world.state), false);
    if (world.state.phase === 'over') break;
  }
  // One finished match in a fresh session: its winner takes a 1-0 cup lead.
  const [home, away] = world.state.score;
  const cup = { home: home > away ? 1 : 0, away: away > home ? 1 : 0 };
  return { screen: SCREEN_OVER, best: '', cup };
}
