// Sunset Strikers: every tuning number and colour in one place. The playfield is a fixed
// 1280x720 logical area; the renderer scales it to the window, so no rule depends on screen size.

export const FIELD = { width: 1280, height: 720 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** The pitch inside the sunset backdrop. Goals sit on the left and right lines. */
export const PITCH = {
  left: 64,
  right: 1216,
  top: 96,
  bottom: 688,
  goalHalf: 92, // the goal mouth runs centre +/- this many pixels
  goalDepth: 30, // how far the net box reaches behind each line
};

export const MATCH_SECONDS = 120;

export const PLAYER = {
  radius: 14,
  speed: 238,
  sprint: 336,
  capturePad: 5, // ball capture reach beyond the two radii
  tackleRange: 32,
  tackleCooldown: 0.9,
  kickCooldown: 0.28,
};

export const BALL = {
  radius: 9,
  friction: 1.12, // exponential velocity decay per second while free
  bounce: 0.68, // wall bounce keep
  captureSpeed: 335, // a free ball faster than this deflects off a field player
  keeperCaptureSpeed: 640, // keepers may claim much faster balls
  passSpeed: 610,
  shotBase: 620,
  shotCharge: 540, // added at full charge
};

export const TEAM_HOME = 0;
export const TEAM_AWAY = 1;

/** Short names for the scoreboard. */
export const TEAM_NAME = ['YOU', 'CPU'];
export const TEAM_FULL = ['Sunset Strikers', 'Harbour City'];

/** Formation as fractions of the pitch for the team defending the LEFT goal; mirrored for the other. */
export const FORMATION = [
  { role: 'GK', fx: 0.035, fy: 0.5 },
  { role: 'DF', fx: 0.2, fy: 0.27 },
  { role: 'DF', fx: 0.2, fy: 0.73 },
  { role: 'MF', fx: 0.4, fy: 0.5 },
  { role: 'ST', fx: 0.56, fy: 0.5 },
];

/** The home striker (FORMATION index) is the player the human controls. */
export const CAPTAIN_INDEX = 4;

export const PALETTE = {
  backdrop: '#2b1030',
  skyTop: '#3b1d5a',
  skyMid: '#a03d63',
  skyLow: '#ff8c42',
  sun: '#ffd97a',
  crowdA: '#5a2a4a',
  crowdB: '#6e3555',
  crowdC: '#46233f',
  pitchA: '#3e9e4f',
  pitchB: '#359548',
  pitchEdge: '#2c7d3c',
  line: '#f4f7ee',
  home: '#ff7a1a',
  homeDark: '#c85a08',
  away: '#29b6f6',
  awayDark: '#0f7fb8',
  keeperHome: '#8e24aa',
  keeperAway: '#fdd835',
  skin: '#f2c79b',
  ball: '#ffffff',
  ballSpot: '#37474f',
  panel: 'rgba(24, 12, 32, 0.88)',
  panelEdge: '#ffb74d',
  text: '#fff7ea',
  muted: '#d9c7b8',
  accent: '#ffd54f',
  stamina: '#7ee787',
  charge: '#ffb300',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the last match's score line is kept between visits (this browser only). */
export const BEST_KEY = 'sunset-strikers.last';
