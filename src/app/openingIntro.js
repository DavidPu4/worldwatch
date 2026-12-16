import { START_VIEW } from '../camera.js';
import { hypot2, wrapLongitude } from '../geo/vector.js';
import { findCamera } from '../render/rendererOf.js';
import { isEmbedded } from './embed.js';
import { prefersReducedMotion } from '../reducedMotion.js';
import { cameraDriver, easeInOutCubic, globeFlight } from '../globeFlight.js';
import { holdOpening, notifyOpeningListeners } from './openingState.js';

// The opening's state lives in ./openingState.js, which renderer code can
// import without the camera bridge this module reaches.
export {
  holdOpening,
  openingPlaying,
  subscribeOpeningState,
} from './openingState.js';

/**
 * The opening: once the world has loaded, the loading screen's logo turns
 * into the globe, which grows to the whole planet's size, turns there to a
 * stop over the view it ends at and only then closes in on a closer one.
 * Everything is timed from one clock, in ms.
 */
export const OPENING = Object.freeze({
  /** The words under the logo fade. */
  textMs: 105,
  /** The logo moves to the centre. */
  centreMs: 630,
  // The rest is timed from the end of the move.
  /** The orbit grows past the screen's edges. */
  orbitMs: 770,
  /** The drawn planet fades into the real one. */
  planetMs: Object.freeze([420, 840]),
  /** The camera's flight starts. */
  flightStartMs: 210,
  /** The globe grows to the whole planet's size. */
  zoomMs: 1120,
  /** It turns there, slowing to a stop over the view it ends at: the turn
   * starts halfway through the zoom and ends this long after it. */
  spinMs: 600,
  /** How far the globe turns, degrees. */
  spinDeg: 120,
});

const EARTH_RADIUS_M = 6371000;
/** How far past the screen's corners the window opens. */
const WINDOW_COVER_MARGIN = 1.15;
/** Never start further out than this, metres. */
const MAX_FAR_HEIGHT_M = 4e8;
/** The whole planet in view. */
const PLANET_HEIGHT_M = START_VIEW.height;

const clamp01 = (x) => Math.min(1, Math.max(0, x));
const easeInCubic = (x) => x ** 3;
const span = (t, [from, to]) => clamp01((t - from) / (to - from));

/** Where each part of the opening stands `t` ms after it starts. */
export function openingStage(t) {
  const move = clamp01(t / OPENING.centreMs);
  const after = t - OPENING.centreMs;
  const orbit = clamp01(after / OPENING.orbitMs);
  return {
    /** The words' opacity. */
    text: 1 - clamp01(t / OPENING.textMs),
    /** How far the logo has moved to the centre, 0–1. */
    centre: easeInOutCubic(move),
    /** Whether the screen is shut except inside the planet. */
    shut: move >= 1,
    /** How far the orbit has grown towards covering the screen, 0–1. */
    orbitGrowth: easeInCubic(orbit),
    /** The orbit's own opacity, and that of the shutter around it. */
    orbitOpacity: 1 - span(orbit, [0.6, 1]),
    shutterOpacity: 1 - span(orbit, [0.85, 1]),
    planetOpacity: 1 - span(after, OPENING.planetMs),
  };
}

/**
 * The camera's flight in, from `farHeight` over the equator, looking straight
 * down. The globe first grows to the whole planet's size (or `target`'s
 * height when that is further out), turns `spinDeg` west to east there,
 * slowing to a stop over `target`, and only then closes in on a closer
 * `target`, turning to its heading, pitch and roll (radians) on the way.
 * With nothing to close in on, it grows to `target`'s height.
 * Returns `{ ms, pose(at) }`: its length, and its pose `at` ms into it.
 */
export function openingFlight({ target, farHeight }) {
  // The turn starts halfway through the zoom, as the drawn planet fades out.
  const turnFromMs = OPENING.zoomMs / 2;
  return globeFlight({
    from: {
      lon: wrapLongitude(target.lon + OPENING.spinDeg),
      lat: 0,
      height: farHeight,
    },
    target,
    cruise: Math.max(PLANET_HEIGHT_M, target.height),
    riseMs: OPENING.zoomMs,
    turnFromMs,
    turnMs: OPENING.zoomMs + OPENING.spinMs - turnFromMs,
  });
}

/**
 * The globe's radius on screen, pixels, from `height` metres straight above
 * it, through a lens of vertical angle `fovy` on a view `viewportHeight`
 * pixels tall.
 */
export function globeRadiusPx(height, { fovy, viewportHeight }) {
  const angle = Math.asin(EARTH_RADIUS_M / (EARTH_RADIUS_M + height));
  return (Math.tan(angle) / Math.tan(fovy / 2)) * (viewportHeight / 2);
}

/** The height at which the globe's radius on screen is `radiusPx`. */
export function heightForGlobeRadius(radiusPx, { fovy, viewportHeight }) {
  const tangent = (radiusPx * Math.tan(fovy / 2)) / (viewportHeight / 2);
  return EARTH_RADIUS_M / Math.sin(Math.atan(tangent)) - EARTH_RADIUS_M;
}

/**
 * How much the orbit must grow, about its centre at the centre of `view`, for
 * its window (the empty circle inside its ring, `windowRadius` pixels) to
 * reach past the view's corners.
 */
function orbitCoverScale(windowRadius, view) {
  return (
    (WINDOW_COVER_MARGIN * hypot2(view.width, view.height)) / 2 / windowRadius
  );
}

/** Open the loading screen through the exact disc of the Worldwatch globe. */
function orbitShutter(svg, disc) {
  const far = 1e5;
  const cx = Number(disc.getAttribute('cx'));
  const cy = Number(disc.getAttribute('cy'));
  const r = Number(disc.getAttribute('r'));
  const shutter = svg.ownerDocument.createElementNS(
    'http://www.w3.org/2000/svg',
    'path',
  );
  shutter.setAttribute(
    'd',
    `M${cx - far},${cy - far}H${cx + far}V${cy + far}H${cx - far}Z` +
      `M${cx - r},${cy}a${r},${r} 0 1,0 ${2 * r},0a${r},${r} 0 1,0 ${-2 * r},0Z`,
  );
  shutter.style.fill = 'var(--bg-dark)';
  shutter.setAttribute('fill-rule', 'evenodd');
  shutter.dataset.openingShutter = '';
  svg.prepend(shutter);
  return shutter;
}

/**
 * Whether the page opens with the opening: not where motion is reduced, not
 * in an embedded view (its host drives the camera, and an inline panel's host
 * may stop animation frames), not on a Stories link (Stories opens its own
 * view) and not with `?intro=0`.
 */
export function openingWanted(win = globalThis.window) {
  if (!win) return false;
  if (prefersReducedMotion(win)) return false;
  if (isEmbedded(win.location)) return false;
  const params = new URLSearchParams(win.location?.search ?? '');
  return !(
    params.get('intro') === '0' ||
    params.has('story') ||
    params.has('stories')
  );
}

/**
 * Play the opening over `loadingScreen`, ending where the camera stands (the
 * start view, or the view a link opened). Returns null when it does not
 * play: without the logo's own parts (an <img> logo opens as with reduced
 * motion), or for a camera at or below the ellipsoid. Else `done`, which
 * settles when the camera has stopped, and `cancel()`. A press, a click, a
 * key, a touch or the wheel skips to the end; any other camera move stops it
 * where it is. The loading screen is `hidden` once the real globe shows, or
 * at once on a cancel.
 * @param {{viewer: object, loadingScreen: HTMLElement, win?: Window,
 *   camera?: object}} options `camera` is the viewer's camera port unless given.
 */
export function playOpeningIntro({
  viewer,
  loadingScreen,
  win = globalThis.window,
  camera = null,
}) {
  if (!openingWanted(win)) return null;
  camera ??= findCamera(viewer);
  if (!camera) return null;
  const target = camera.pose();
  if (
    !Number.isFinite(target.height) ||
    target.height <= 0 ||
    !Number.isFinite(target.lon) ||
    !Number.isFinite(target.lat)
  )
    return null;
  const doc = loadingScreen.ownerDocument;
  const logo = loadingScreen.querySelector('.loader-logo');
  const svg = logo?.querySelector('svg');
  const orbit = svg?.querySelector('[data-orbit]');
  const shadow = svg?.querySelector('[data-orbit-shadow]');
  const planet = svg?.querySelector('[data-planet]');
  const disc = planet?.querySelector('circle');
  if (!orbit || !disc) return null;
  const shutter = orbitShutter(svg, disc);

  loadingScreen.classList.add('opening');
  const release = holdOpening();
  // Match the camera to the round planet, excluding the sweeping orbit.
  const planetRect = disc.getBoundingClientRect();
  const view = (
    doc.getElementById('cesiumContainer') ?? doc.documentElement
  ).getBoundingClientRect();
  const viewportHeight = view.height || win.innerHeight;
  const lens = { fovy: target.fovy, viewportHeight };
  const planetRadius = planetRect.width / 2;
  const farHeight = Math.min(
    MAX_FAR_HEIGHT_M,
    Math.max(target.height * 2, heightForGlobeRadius(planetRadius, lens)),
  );
  const toCentre = {
    x: view.left + view.width / 2 - (planetRect.left + planetRect.width / 2),
    y: view.top + view.height / 2 - (planetRect.top + planetRect.height / 2),
  };
  const startRadius = globeRadiusPx(farHeight, lens);
  // Where the far start is capped (a wide screen), the globe there is larger
  // than the drawn planet: the logo grows to it on its way to the centre,
  // under the cover, and matches it from then on.
  const discScale = planetRadius > 0 ? startRadius / planetRadius : 1;
  const orbitCover = planetRadius
    ? orbitCoverScale(planetRadius, {
        width: view.width || win.innerWidth,
        height: viewportHeight,
      })
    : 1;

  const driver = cameraDriver(camera);

  let resolveDone;
  const done = new Promise((resolve) => {
    resolveDone = resolve;
  });
  let frame = 0;
  let finished = false;
  const hide = () => loadingScreen.classList.add('hidden');
  const stopCommands = camera.onCommand(() => {
    if (!driver.driving) finish();
  });
  const inputs = ['pointerdown', 'click', 'wheel', 'keydown', 'touchstart'];
  const onInput = () => finish({ land: true });
  for (const type of inputs)
    win.addEventListener(type, onInput, { capture: true, passive: true });

  function finish({ land = false } = {}) {
    if (finished) return;
    finished = true;
    // Ended now; listeners hear it once the cover is hidden (below).
    release({ notify: false });
    try {
      if (frame) win.cancelAnimationFrame(frame);
      stopCommands();
      for (const type of inputs)
        win.removeEventListener(type, onInput, { capture: true });
      if (land) driver.place(target);
    } finally {
      hide();
      notifyOpeningListeners();
      resolveDone();
    }
  }

  const flight = openingFlight({ target, farHeight });
  const start = win.performance.now();
  const step = () => {
    frame = 0;
    if (finished) return;
    try {
      if (driver.since() === 'moved') {
        finish();
        return;
      }
      const t = win.performance.now() - start;
      const flown = t - OPENING.centreMs - OPENING.flightStartMs;
      if (flown >= flight.ms) {
        finish({ land: true });
        return;
      }
      const stage = openingStage(t);
      const pose = flight.pose(flown);
      driver.place(pose);
      const scale =
        (globeRadiusPx(pose.height, lens) / startRadius) *
        (1 + (discScale - 1) * stage.centre);
      loadingScreen.style.setProperty('--opening-text', stage.text);
      // Once the logo is centred, the shutter around the orbit is the cover.
      loadingScreen.style.setProperty('--opening-veil', stage.shut ? 0 : 1);
      logo.style.transform = `translate(${toCentre.x * stage.centre}px, ${
        toCentre.y * stage.centre
      }px) scale(${scale})`;
      const orbitScale = `scale(${1 + (orbitCover - 1) * stage.orbitGrowth})`;
      orbit.style.transform = orbitScale;
      orbit.style.opacity = stage.orbitOpacity;
      shutter.style.transform = orbitScale;
      shutter.style.opacity = stage.shutterOpacity;
      if (shadow) shadow.style.opacity = 1 - stage.centre;
      planet.style.opacity = stage.planetOpacity;
      if (stage.planetOpacity === 0) hide();
      frame = win.requestAnimationFrame(step);
    } catch (error) {
      finish();
      throw error;
    }
  };
  step();
  return { done, cancel: () => finish() };
}
