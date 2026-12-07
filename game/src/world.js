// Sunset Strikers: the match rules and state, with no drawing and no browser in it.
// Five-a-side on a horizontal pitch: the home team (orange, the human's) attacks the right
// goal, the visitors (blue) attack the left. step() advances one fixed step with the human's
// control for the home striker (or null, when every player is AI-driven: the title demo and
// the screenshot scenes) and returns what happened as bit flags for the caller to react to.
import { BALL, CAPTAIN_INDEX, FORMATION, MATCH_SECONDS, PITCH, PLAYER, TEAM_AWAY, TEAM_HOME } from './config.js';

export const EVENT_GOAL_HOME = 1;
export const EVENT_GOAL_AWAY = 2;
export const EVENT_KICK = 4;
export const EVENT_OVER = 8;

const CENTRE_X = (PITCH.left + PITCH.right) / 2;
const CENTRE_Y = (PITCH.top + PITCH.bottom) / 2;
const PITCH_W = PITCH.right - PITCH.left;
const PITCH_H = PITCH.bottom - PITCH.top;

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const dist = (ax, ay, bx, by) => Math.hypot(bx - ax, by - ay);

function homePosition(team, index) {
  const spot = FORMATION[index];
  const x = team === TEAM_HOME ? PITCH.left + spot.fx * PITCH_W : PITCH.right - spot.fx * PITCH_W;
  return { x, y: PITCH.top + spot.fy * PITCH_H };
}

/** The goal a team attacks: home attacks right, away attacks left. */
function attackGoal(team) {
  return team === TEAM_HOME ? { x: PITCH.right, y: CENTRE_Y } : { x: PITCH.left, y: CENTRE_Y };
}
function ownGoal(team) {
  return team === TEAM_HOME ? { x: PITCH.left, y: CENTRE_Y } : { x: PITCH.right, y: CENTRE_Y };
}

export function createWorld(random) {
  const players = [];
  for (let team = 0; team < 2; team += 1) {
    for (let index = 0; index < FORMATION.length; index += 1) {
      const home = homePosition(team, index);
      players.push({
        team,
        index,
        role: FORMATION[index].role,
        human: team === TEAM_HOME && index === CAPTAIN_INDEX,
        x: home.x,
        y: home.y,
        vx: 0,
        vy: 0,
        hx: home.x,
        hy: home.y,
        faceX: team === TEAM_HOME ? 1 : -1,
        faceY: 0,
        stamina: 1,
        tackleCd: 0,
        kickCd: 0,
        holdT: 0, // seconds this player has owned the ball
      });
    }
  }
  const ball = { x: CENTRE_X, y: CENTRE_Y, vx: 0, vy: 0, owner: null };
  const state = {
    players,
    ball,
    score: [0, 0],
    shots: [0, 0],
    possession: [0, 0], // seconds owned, per team
    timeLeft: MATCH_SECONDS,
    phase: 'play', // 'play' | 'celebrate' | 'over'
    celebrateT: 0,
    lastScorer: -1,
    chargeDisplay: 0, // set by the caller (main/pilot) for the renderer
  };

  const captain = players[TEAM_HOME * FORMATION.length + CAPTAIN_INDEX];

  function resetPositions(kickoffTeam) {
    for (const p of players) {
      const home = homePosition(p.team, p.index);
      p.x = home.x;
      p.y = home.y;
      p.vx = 0;
      p.vy = 0;
      p.faceX = p.team === TEAM_HOME ? 1 : -1;
      p.faceY = 0;
      p.stamina = 1;
      p.tackleCd = 0;
      p.kickCd = 0;
      p.holdT = 0;
    }
    ball.x = CENTRE_X;
    ball.y = CENTRE_Y;
    ball.vx = 0;
    ball.vy = 0;
    ball.owner = players[kickoffTeam * FORMATION.length + CAPTAIN_INDEX];
    ball.owner.holdT = 0;
  }

  function reset() {
    state.score = [0, 0];
    state.shots = [0, 0];
    state.possession = [0, 0];
    state.timeLeft = MATCH_SECONDS;
    state.phase = 'play';
    state.celebrateT = 0;
    state.lastScorer = -1;
    state.chargeDisplay = 0;
    resetPositions(TEAM_HOME);
  }

  // ---- ball actions -------------------------------------------------------

  function releaseBall(kicker, vx, vy) {
    ball.owner = null;
    ball.x = kicker.x + kicker.faceX * (PLAYER.radius + BALL.radius + 2);
    ball.y = kicker.y + kicker.faceY * (PLAYER.radius + BALL.radius + 2);
    ball.vx = vx;
    ball.vy = vy;
    kicker.kickCd = PLAYER.kickCooldown;
    kicker.holdT = 0;
  }

  function shootBall(kicker, power, aimY) {
    const goal = attackGoal(kicker.team);
    const tx = goal.x + (kicker.team === TEAM_HOME ? PITCH.goalDepth : -PITCH.goalDepth);
    const ty = clamp(aimY === null ? goal.y : aimY, CENTRE_Y - PITCH.goalHalf + 14, CENTRE_Y + PITCH.goalHalf - 14);
    const d = Math.max(1, dist(kicker.x, kicker.y, tx, ty));
    const speed = BALL.shotBase + BALL.shotCharge * clamp(power, 0, 1);
    state.shots[kicker.team] += 1;
    releaseBall(kicker, ((tx - kicker.x) / d) * speed, ((ty - kicker.y) / d) * speed);
    return EVENT_KICK;
  }

  function passBall(kicker, dirX, dirY) {
    let best = null;
    let bestScore = -Infinity;
    for (const mate of players) {
      if (mate.team !== kicker.team || mate === kicker) continue;
      const dx = mate.x - kicker.x;
      const dy = mate.y - kicker.y;
      const d = Math.max(1, Math.hypot(dx, dy));
      const align = (dx * dirX + dy * dirY) / d;
      const forward = kicker.team === TEAM_HOME ? dx : -dx;
      const score = align * 2 + clamp(forward / PITCH_W, -0.4, 0.6) - (mate.role === 'GK' ? 1.2 : 0);
      if (score > bestScore) {
        bestScore = score;
        best = mate;
      }
    }
    if (best === null) return 0;
    const tx = best.x + best.vx * 0.22;
    const ty = best.y + best.vy * 0.22;
    const d = Math.max(1, dist(kicker.x, kicker.y, tx, ty));
    releaseBall(kicker, ((tx - kicker.x) / d) * BALL.passSpeed, ((ty - kicker.y) / d) * BALL.passSpeed);
    return EVENT_KICK;
  }

  function clearBall(kicker) {
    // A keeper's punt: long, toward the far half and away from the centre crowd.
    const dirX = kicker.team === TEAM_HOME ? 1 : -1;
    const dirY = (kicker.y < CENTRE_Y ? 1 : -1) * 0.45;
    const d = Math.hypot(dirX, dirY);
    releaseBall(kicker, (dirX / d) * 720, (dirY / d) * 720);
    return EVENT_KICK;
  }

  // ---- AI -----------------------------------------------------------------

  function nearestOpponent(p) {
    let best = null;
    let bestD = Infinity;
    for (const o of players) {
      if (o.team === p.team) continue;
      const d = dist(p.x, p.y, o.x, o.y);
      if (d < bestD) {
        bestD = d;
        best = o;
      }
    }
    return { player: best, d: bestD };
  }

  function moveIntent(p, tx, ty, sprint) {
    const dx = tx - p.x;
    const dy = ty - p.y;
    const d = Math.hypot(dx, dy);
    if (d < 4) return { mx: 0, my: 0, sprint: false };
    return { mx: dx / d, my: dy / d, sprint: sprint && d > 60 };
  }

  /** One AI brain for every non-human player (and the captain when control is null). */
  function aiControl(p, demo) {
    const idle = { mx: 0, my: 0, sprint: false, pass: false, tackle: false, shoot: null };
    if (state.phase === 'celebrate') {
      // The scoring team celebrates in place; everyone else drifts back to formation.
      if (p.team === state.lastScorer) return idle;
      return { ...moveIntent(p, p.hx, p.hy, false), pass: false, tackle: false, shoot: null };
    }
    const owner = ball.owner;
    const goal = attackGoal(p.team);
    const mine = ownGoal(p.team);

    if (p.role === 'GK') {
      if (owner === p) {
        if (p.holdT > 0.55) return { ...idle, clear: true };
        return idle;
      }
      // Guard the line properly: stand a step off it, track the ball's height
      // early (an opponent can shoot from 320px out, so waiting until the ball
      // is close leaves no time to react), and sprint across the goal whenever
      // the target spot is any real distance away. Only charge off the line
      // when the ball is right on top of the goal: a loose ball to smother, or
      // a carrier close enough to tackle before he can shoot.
      const outX = mine.x + (p.team === TEAM_HOME ? 30 : -30);
      const goalDist = dist(ball.x, ball.y, mine.x, mine.y);
      if (!owner && goalDist < 150) {
        const intent = moveIntent(p, ball.x, ball.y, true);
        return { ...intent, pass: false, tackle: false, shoot: null };
      }
      if (owner && owner.team !== p.team && goalDist < 120) {
        const intent = moveIntent(p, ball.x, ball.y, true);
        return { ...intent, pass: false, tackle: true, shoot: null };
      }
      const ty = clamp(ball.y, CENTRE_Y - PITCH.goalHalf - 10, CENTRE_Y + PITCH.goalHalf + 10);
      return { ...moveIntent(p, outX, ty, true), pass: false, tackle: false, shoot: null };
    }

    if (owner === p) {
      // Dribble at the goal, veer from the nearest marker, shoot in range, pass when pressed.
      // The visitors build up more patiently: their carrier never sprints on the
      // ball (so a sprinting presser can run him down) and keeps a real margin
      // of aim error instead of picking out the far corner every time — but he
      // does get to play: he only veers when a marker is right on top of him,
      // holds the ball until a marker closes to 75px before moving it on, and
      // pulls the trigger from 260px out with honest pace (0.45-0.75), so the
      // away side actually shoots instead of passing itself to death while the
      // keeper still claims most of the long ones.
      const away = p.team === TEAM_AWAY;
      const opp = nearestOpponent(p);
      let ty = goal.y;
      if (opp.d < (away ? 46 : 64) && opp.player) ty += (p.y <= opp.player.y ? -1 : 1) * 90;
      const intent = moveIntent(p, goal.x, ty, !away && opp.d > 130);
      const out = { ...intent, pass: false, tackle: false, shoot: null };
      const goalDist = dist(p.x, p.y, goal.x, goal.y);
      const shootRange = away ? 260 : 320;
      if (p.holdT > (away ? 0.5 : 0.35)) {
        if (goalDist < shootRange) {
          const gk = players[(1 - p.team) * FORMATION.length];
          let aim = CENTRE_Y + (gk.y <= CENTRE_Y ? 1 : -1) * PITCH.goalHalf * 0.62;
          let power = 0.5 + 0.35 * (1 - goalDist / 320) + random() * 0.08;
          if (away) {
            aim += (random() - 0.5) * 64;
            power = 0.45 + 0.25 * (1 - goalDist / shootRange) + random() * 0.05;
          }
          out.shoot = { power, aimY: aim };
        } else if (opp.d < (away ? 75 : 48)) out.pass = true;
      }
      return out;
    }

    if (owner && owner.team === p.team) {
      // Support: a passing option ahead of the ball, spread from its line.
      const ahead = owner.x + (p.team === TEAM_HOME ? 130 : -130);
      const spread = p.hy + (p.index % 2 === 0 ? -36 : 36);
      return { ...moveIntent(p, clamp(ahead, PITCH.left + 20, PITCH.right - 20), clamp(spread, PITCH.top + 20, PITCH.bottom - 20), false), pass: false, tackle: false, shoot: null };
    }

    if (owner) {
      // Defend: the closest player presses the carrier and tackles in range; the next guards
      // the line to goal; the rest take formation shifted toward the ball.
      let presser = null;
      let presserD = Infinity;
      let second = null;
      let secondD = Infinity;
      for (const mate of players) {
        if (mate.team !== p.team || mate.role === 'GK') continue;
        const d = dist(mate.x, mate.y, owner.x, owner.y);
        if (d < presserD) {
          second = presser;
          secondD = presserD;
          presser = mate;
          presserD = d;
        } else if (d < secondD) {
          second = mate;
          secondD = d;
        }
      }
      if (p === presser) {
        // Press at full sprint the whole way in and start the tackle a touch
        // early: a carrier strolling forward should get caught, not watched —
        // but only a touch, so a carrier with a head of steam (the visitors'
        // dribble, say) sometimes slips past and reaches the final third.
        const intent = moveIntent(p, owner.x, owner.y, true);
        return { ...intent, pass: false, tackle: presserD < PLAYER.tackleRange + 10, shoot: null };
      }
      if (p === second) {
        // Once the carrier is in the defensive third the second man joins the
        // press instead of guarding empty grass; further out he stays goal-side.
        if (dist(owner.x, owner.y, mine.x, mine.y) < 330) {
          const intent = moveIntent(p, owner.x, owner.y, true);
          return { ...intent, pass: false, tackle: secondD < PLAYER.tackleRange + 10, shoot: null };
        }
        const gx = owner.x + (mine.x - owner.x) * 0.35;
        const gy = owner.y + (mine.y - owner.y) * 0.35;
        return { ...moveIntent(p, gx, gy, false), pass: false, tackle: false, shoot: null };
      }
      return formationIntent(p);
    }

    // Loose ball: the closest outfield player on each side chases it.
    let chaser = null;
    let chaserD = Infinity;
    for (const mate of players) {
      if (mate.team !== p.team || mate.role === 'GK') continue;
      const d = dist(mate.x, mate.y, ball.x, ball.y);
      if (d < chaserD) {
        chaser = mate;
        chaserD = d;
      }
    }
    if (p === chaser) {
      const lead = clamp(Math.hypot(ball.vx, ball.vy) * 0.12, 0, 26);
      const d = Math.max(1, Math.hypot(ball.vx, ball.vy));
      return { ...moveIntent(p, ball.x + (ball.vx / d) * lead, ball.y + (ball.vy / d) * lead, chaserD > 110), pass: false, tackle: false, shoot: null };
    }
    return formationIntent(p);
  }

  function formationIntent(p) {
    const shiftX = (ball.x - CENTRE_X) * 0.22;
    const tx = clamp(p.hx + shiftX, PITCH.left + PLAYER.radius, PITCH.right - PLAYER.radius);
    return { ...moveIntent(p, tx, p.hy, false), pass: false, tackle: false, shoot: null };
  }

  // ---- one step -------------------------------------------------------------

  /**
   * Advance one fixed step. `control` steers the home captain:
   * { mx, my, sprint, pass, tackle, shoot: null | { power, aimY } } — or null for all-AI.
   * With `demo` set the clock and the score are frozen (the title backdrop).
   */
  function step(dt, control, demo) {
    let events = 0;
    if (state.phase === 'over') return events;

    // The match clock is world time, not wall time: it runs in every live phase
    // (open play and a goal celebration alike) and only the demo leaves it
    // alone, so state.timeLeft is always MATCH_SECONDS minus the simulated
    // time played. The scoreboard renders timeLeft, so it counts down with
    // the simulation and reaches 0:00 exactly when the match ends.
    if (!demo) {
      state.timeLeft -= dt;
      if (state.timeLeft <= 0) {
        state.timeLeft = 0;
        state.phase = 'over';
        ball.owner = null;
        return EVENT_OVER;
      }
    }

    if (state.phase === 'celebrate') {
      state.celebrateT -= dt;
      if (state.celebrateT <= 0) {
        state.phase = 'play';
        resetPositions(1 - state.lastScorer); // the team that conceded kicks off
      }
    } else if (!demo) {
      if (ball.owner) state.possession[ball.owner.team] += dt;
    }

    // Decide every player's intent.
    const intents = new Map();
    for (const p of players) {
      if (p.human && control && state.phase === 'play') {
        intents.set(p, {
          mx: control.mx || 0,
          my: control.my || 0,
          sprint: !!control.sprint,
          pass: !!control.pass,
          tackle: !!control.tackle,
          shoot: control.shoot || null,
          clear: false,
        });
      } else {
        intents.set(p, aiControl(p, demo));
      }
    }

    // Move the players.
    for (const p of players) {
      const intent = intents.get(p);
      let speed = PLAYER.speed;
      if (intent.sprint && p.stamina > 0.02) {
        speed = PLAYER.sprint;
        p.stamina = Math.max(0, p.stamina - dt * 0.34);
      } else {
        p.stamina = Math.min(1, p.stamina + dt * 0.16);
      }
      const mag = Math.hypot(intent.mx, intent.my);
      const nx = mag > 1 ? intent.mx / mag : intent.mx;
      const ny = mag > 1 ? intent.my / mag : intent.my;
      p.vx = nx * (mag > 0.05 ? speed : 0);
      p.vy = ny * (mag > 0.05 ? speed : 0);
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      if (mag > 0.05) {
        p.faceX = nx;
        p.faceY = ny;
      }
      const minX = PITCH.left + (p.role === 'GK' ? -12 : PLAYER.radius);
      const maxX = PITCH.right + (p.role === 'GK' ? 12 : -PLAYER.radius);
      p.x = clamp(p.x, minX, maxX);
      p.y = clamp(p.y, PITCH.top + PLAYER.radius, PITCH.bottom - PLAYER.radius);
      if (p.tackleCd > 0) p.tackleCd -= dt;
      if (p.kickCd > 0) p.kickCd -= dt;
      if (ball.owner === p) p.holdT += dt;
      else p.holdT = 0;
    }

    // Gentle separation so players do not stack into one blob.
    for (let i = 0; i < players.length; i += 1) {
      for (let j = i + 1; j < players.length; j += 1) {
        const a = players[i];
        const b = players[j];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const d = Math.hypot(dx, dy);
        const min = PLAYER.radius * 2 - 2;
        if (d > 0.01 && d < min) {
          const push = ((min - d) / 2) * 0.6;
          const ux = dx / d;
          const uy = dy / d;
          a.x -= ux * push;
          a.y -= uy * push;
          b.x += ux * push;
          b.y += uy * push;
        }
      }
    }

    // Ball actions: a keeper's punt, shots, passes, tackles.
    for (const p of players) {
      const intent = intents.get(p);
      if (ball.owner === p) {
        if (intent.clear) events |= clearBall(p);
        else if (intent.shoot) events |= shootBall(p, intent.shoot.power, intent.shoot.aimY);
        else if (intent.pass) {
          const dirX = intent.mx !== 0 || intent.my !== 0 ? intent.mx : p.faceX;
          const dirY = intent.mx !== 0 || intent.my !== 0 ? intent.my : p.faceY;
          const d = Math.max(1, Math.hypot(dirX, dirY));
          events |= passBall(p, dirX / d, dirY / d);
        }
      } else if (intent.tackle && ball.owner && ball.owner.team !== p.team && p.tackleCd <= 0) {
        if (dist(p.x, p.y, ball.owner.x, ball.owner.y) < PLAYER.tackleRange) {
          const victim = ball.owner;
          ball.owner = p;
          p.tackleCd = PLAYER.tackleCooldown;
          p.holdT = 0;
          victim.kickCd = 0.55; // a beaten player cannot win it straight back
          events |= EVENT_KICK;
        } else {
          p.tackleCd = 0.45; // a whiffed tackle costs a longer beat than it used to
        }
      }
    }

    // The ball itself.
    if (ball.owner) {
      const o = ball.owner;
      ball.x = o.x + o.faceX * (PLAYER.radius + BALL.radius + 1);
      ball.y = o.y + o.faceY * (PLAYER.radius + BALL.radius + 1);
      ball.vx = o.vx;
      ball.vy = o.vy;
    } else {
      ball.x += ball.vx * dt;
      ball.y += ball.vy * dt;
      const decay = Math.exp(-BALL.friction * dt);
      ball.vx *= decay;
      ball.vy *= decay;

      // Top and bottom walls always bounce.
      if (ball.y < PITCH.top + BALL.radius) {
        ball.y = PITCH.top + BALL.radius;
        ball.vy = Math.abs(ball.vy) * BALL.bounce;
      } else if (ball.y > PITCH.bottom - BALL.radius) {
        ball.y = PITCH.bottom - BALL.radius;
        ball.vy = -Math.abs(ball.vy) * BALL.bounce;
      }

      // The ends: a goal inside the mouth, a bounce outside it. A goal is only
      // seen while the phase is 'play': during a celebration (and after full
      // time) the ball waits on the centre spot and goal detection stays off
      // until the kickoff reset returns the phase to 'play'.
      const inMouth = Math.abs(ball.y - CENTRE_Y) < PITCH.goalHalf;
      if (state.phase === 'play') {
        if (ball.x < PITCH.left - 6 && inMouth) return goal(TEAM_AWAY, events, demo);
        if (ball.x > PITCH.right + 6 && inMouth) return goal(TEAM_HOME, events, demo);
      }
      if (ball.x < PITCH.left + BALL.radius && !inMouth) {
        ball.x = PITCH.left + BALL.radius;
        ball.vx = Math.abs(ball.vx) * BALL.bounce;
      } else if (ball.x > PITCH.right - BALL.radius && !inMouth) {
        ball.x = PITCH.right - BALL.radius;
        ball.vx = -Math.abs(ball.vx) * BALL.bounce;
      }
      // Behind a goal (inside the net box) the ball stops dead.
      if (ball.x < PITCH.left - PITCH.goalDepth) {
        ball.x = PITCH.left - PITCH.goalDepth;
        ball.vx = 0;
        ball.vy = 0;
      } else if (ball.x > PITCH.right + PITCH.goalDepth) {
        ball.x = PITCH.right + PITCH.goalDepth;
        ball.vx = 0;
        ball.vy = 0;
      }

      // During a celebration nobody picks the ball up: it stays held on the
      // centre spot until the kickoff reset hands it to the conceding team.
      if (state.phase === 'play') touchBall();
    }
    return events;
  }

  function goal(scorer, events, demo) {
    if (!demo) {
      state.score[scorer] += 1;
      state.lastScorer = scorer;
      state.phase = 'celebrate';
      state.celebrateT = 2.4;
      ball.owner = null;
      // The goal is latched the moment it is counted: the ball leaves the net at
      // once and waits on the centre spot for the kickoff, so it can never sit in
      // the goal mouth and be counted again on the next step.
      ball.x = CENTRE_X;
      ball.y = CENTRE_Y;
      ball.vx = 0;
      ball.vy = 0;
      return events | (scorer === TEAM_HOME ? EVENT_GOAL_HOME : EVENT_GOAL_AWAY);
    }
    resetPositions(1 - scorer);
    return events;
  }

  /** Capture or deflect a free ball that reaches a player. */
  function touchBall() {
    const speed = Math.hypot(ball.vx, ball.vy);
    let best = null;
    let bestD = Infinity;
    for (const p of players) {
      if (p.kickCd > 0) continue;
      const d = dist(p.x, p.y, ball.x, ball.y);
      // A keeper guards with his whole reach, not just his boots: his capture
      // zone is far wider than a field player's, so a shot has to beat him by
      // real distance, not by a few pixels.
      const pad = p.role === 'GK' ? PLAYER.capturePad + 26 : PLAYER.capturePad;
      if (d < PLAYER.radius + BALL.radius + pad && d < bestD) {
        best = p;
        bestD = d;
      }
    }
    if (best === null) return;
    // Keepers claim driven shots too: their handling limit sits above full
    // shot pace, so anything that reaches the keeper's zone is held. A ball
    // somehow hotter than that still glances off him and loses most of its
    // pace instead of flying straight in.
    const limit = best.role === 'GK' ? BALL.keeperCaptureSpeed * 2 : BALL.captureSpeed;
    if (speed <= limit) {
      ball.owner = best;
      best.holdT = 0;
      return;
    }
    // Too hot to hold: it glances off the player and loses pace.
    const nx = (ball.x - best.x) / Math.max(1, bestD);
    const ny = (ball.y - best.y) / Math.max(1, bestD);
    ball.x = best.x + nx * (PLAYER.radius + BALL.radius + 1);
    ball.y = best.y + ny * (PLAYER.radius + BALL.radius + 1);
    const dot = ball.vx * nx + ball.vy * ny;
    ball.vx = (ball.vx - 2 * dot * nx) * 0.45;
    ball.vy = (ball.vy - 2 * dot * ny) * 0.45;
    best.kickCd = 0.18;
  }

  reset();
  return { state, reset, step, captain };
}
