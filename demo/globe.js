import {
  ESRI_TILES,
  ESRI_IMAGERY_CARD_CREDIT,
  ESRI_PLACES_TILES,
} from '../src/maps/attribution.js';
import { kinds } from './feeds.js';

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const earth = 'cesium/Assets/Textures/NaturalEarthII/';
const loadCesium = () => {
  window.CESIUM_BASE_URL = new URL('cesium/', location.href).href;
  const css = document.createElement('link');
  css.rel = 'stylesheet';
  css.href = './cesium/Widgets/widgets.css';
  document.head.append(css);
  return new Promise((ok, bad) => {
    const script = document.createElement('script');
    script.src = './cesium/Cesium.js';
    script.onload = () => ok(window.Cesium);
    script.onerror = bad;
    document.head.append(script);
  });
};

// Project the same feed and edition geometry in both the WebGL and low-power renderers.
export function startMap(root, onPick, onMode) {
  const holder = root.querySelector('.earth'),
    canvas = root.querySelector('.overlay'),
    ctx = canvas.getContext('2d');
  const dims = () => [root.clientWidth, root.clientHeight];
  let entries = [],
    areas = [],
    focus = '',
    hits = [],
    tag = null,
    move = null,
    engine,
    chosen = null;
  const home = () => ({
    lon: 35,
    lat: 26,
    height: Math.min(
      38000000,
      11200000 *
        Math.max(
          root.clientHeight / root.clientWidth,
          root.clientWidth / root.clientHeight,
          1.18,
        ),
    ),
  });
  const paint = () => {
    if (!engine) return;
    const [w, h] = dims();
    const scale = Math.min(2, window.devicePixelRatio || 1);
    if (
      canvas.width !== Math.round(w * scale) ||
      canvas.height !== Math.round(h * scale)
    ) {
      canvas.width = Math.round(w * scale);
      canvas.height = Math.round(h * scale);
    }
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    ctx.clearRect(0, 0, w, h);
    const project = engine.project;
    for (const { geometry: g, properties: p } of areas) {
      ctx.lineWidth = p.emphasis ? 1.35 : 0.85;
      ctx.fillStyle = p.fill;
      ctx.strokeStyle = p.stroke;
      for (const poly of g.type === 'Polygon'
        ? [g.coordinates]
        : g.coordinates) {
        ctx.beginPath();
        for (const ring of poly) {
          let first = true;
          for (const [lon, lat] of ring) {
            const xy = project(lon, lat);
            if (!xy) {
              first = true;
              continue;
            }
            if (first) ctx.moveTo(...xy);
            else ctx.lineTo(...xy);
            first = false;
          }
          ctx.closePath();
        }
        ctx.globalAlpha = p.opacity;
        ctx.fill('evenodd');
        ctx.globalAlpha = 0.94;
        ctx.stroke();
      }
    }
    ctx.globalAlpha = 1;
    hits = [];
    const buckets = new Map();
    for (const e of entries) {
      const xy = project(e.lon, e.lat);
      if (!xy) continue;
      const [x, y] = xy;
      if (x < 0 || x > w || y < 0 || y > h) continue;
      const cell = Math.round(x / 22) + ',' + Math.round(y / 22);
      if (!buckets.has(cell)) buckets.set(cell, { x, y, events: [] });
      const bin = buckets.get(cell);
      if (e.id === focus) {
        bin.events.unshift(e);
        bin.x = x;
        bin.y = y;
      } else bin.events.push(e);
    }
    let highlight;
    for (const b of buckets.values()) {
      const { x, y, events } = b;
      const active = events[0].id === focus;
      const color = kinds[events[0].kind].color;
      const size = events.length > 1 ? 10 : 5;
      const dot = (radius, fill) => {
        ctx.fillStyle = fill;
        ctx.beginPath();
        ctx.arc(x, y, radius, 0, 2 * Math.PI);
        ctx.fill();
      };
      dot(size + 6, color + '31');
      dot(size + 1.5, '#071320');
      dot(size, color);
      if (events.length > 1) {
        ctx.fillStyle = '#051524';
        ctx.font = 'bold 11px system-ui';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(events.length, x, y + 0.3);
      }
      if (active) {
        highlight = b;
        ctx.lineWidth = 2;
        ctx.strokeStyle = '#fff';
        ctx.beginPath();
        ctx.arc(x, y, size + 5, 0, 2 * Math.PI);
        ctx.stroke();
      }
      hits.push(b);
    }
    const item = tag || highlight;
    if (item) {
      const txt = item.events[0].place.slice(0, 40);
      ctx.font = '600 13px system-ui';
      ctx.textBaseline = 'middle';
      ctx.textAlign = 'center';
      const width = Math.min(w - 10, ctx.measureText(txt).width + 26);
      const x = clamp(item.x, width / 2 + 4, w - width / 2 - 4),
        y = clamp(item.y - 37, 19, h - 19);
      ctx.fillStyle = '#081521f5';
      ctx.beginPath();
      ctx.roundRect(x - width / 2, y - 15, width, 30, 7);
      ctx.fill();
      ctx.fillStyle = '#fff';
      ctx.fillText(txt, x, y, width - 10);
    }
  };
  function hit(e) {
    const box = root.getBoundingClientRect(),
      x = e.clientX - box.left,
      y = e.clientY - box.top;
    let best = null,
      dist = e.pointerType === 'touch' ? 23 : 15;
    for (const b of hits) {
      const d = Math.hypot(b.x - x, b.y - y);
      if (d < dist) {
        dist = d;
        best = b;
      }
    }
    return best;
  }
  holder.addEventListener('pointerdown', (e) => {
    move = [e.clientX, e.clientY];
    tag = null;
  });
  holder.addEventListener('pointerup', (e) => {
    if (move && Math.hypot(e.clientX - move[0], e.clientY - move[1]) < 6) {
      const pick = hit(e);
      if (pick) onPick(pick.events);
    }
    move = null;
    tag = null;
    paint();
  });
  holder.addEventListener('pointerleave', () => {
    tag = move = null;
    paint();
  });
  holder.addEventListener('pointermove', (e) => {
    if (move || e.pointerType === 'touch') return;
    const next = hit(e);
    if (tag?.events[0]?.id !== next?.events[0]?.id) {
      tag = next;
      holder.style.cursor = tag ? 'pointer' : '';
      paint();
    }
  });
  const setView = (view, instant = false) => {
    chosen = view;
    tag = null;
    engine?.fly(view || home(), instant);
  };
  const fallback = () => {
    if (engine?.flat) return;
    const flat = document.createElement('canvas');
    holder.replaceChildren(flat);
    const c = flat.getContext('2d');
    let x = 0,
      y = 0,
      z = 1;
    const tiles = [];
    const draw = () => {
      const [w, h] = dims();
      flat.width = w;
      flat.height = h;
      const size = z * Math.max(w, h * 2),
        n = size / 8;
      const dx = w / 2 - (x / 360 + 0.5) * size,
        dy = h / 2 + ((y / 180 - 0.5) * size) / 2;
      for (let k = -1; k <= 1; k++)
        for (const { img, i, j } of tiles) {
          if (img.naturalWidth)
            c.drawImage(
              img,
              dx + i * n + k * size,
              dy + j * n,
              n + 0.5,
              n + 0.5,
            );
        }
      paint();
    };
    for (let i = 0; i < 8; i++)
      for (let j = 0; j < 4; j++) {
        const img = new Image();
        img.onload = draw;
        img.src = earth + '2/' + i + '/' + (3 - j) + '.jpg';
        tiles.push({ i, j, img });
      }
    engine = {
      flat: true,
      project(lon, lat) {
        const [w, h] = dims(),
          size = z * Math.max(w, h * 2);
        return [
          w / 2 + ((((lon - x + 540) % 360) - 180) / 360) * size,
          h / 2 - ((lat - y) / 360) * size,
        ];
      },
      fly(v) {
        x = v.lon;
        y = v.height > 9000000 ? 0 : v.lat;
        z = clamp(11500000 / v.height, 1, 220);
        draw();
      },
      zoom(f) {
        z = clamp(z * f, 1, 220);
        draw();
      },
    };
    flat.onpointerdown = (e) => flat.setPointerCapture(e.pointerId);
    flat.onpointermove = (e) => {
      if (!flat.hasPointerCapture(e.pointerId)) return;
      const q = 360 / Math.max(flat.width, 2 * flat.height) / z;
      x = ((x - e.movementX * q + 540) % 360) - 180;
      y = clamp(y + e.movementY * q, -85, 85);
      draw();
    };
    flat.onwheel = (e) => {
      e.preventDefault();
      engine.zoom(e.deltaY > 0 ? 0.8 : 1.25);
    };
    new ResizeObserver(draw).observe(root);
    onMode('2D');
    setView(chosen, true);
  };
  async function start() {
    if (!document.createElement('canvas').getContext('webgl2'))
      return fallback();
    const C = await loadCesium();
    C.Ion.defaultAccessToken = '';
    const base = new C.UrlTemplateImageryProvider({
      url: earth + '{z}/{x}/{reverseY}.jpg',
      tilingScheme: new C.GeographicTilingScheme(),
      maximumLevel: 2,
      credit: 'Natural Earth',
    });
    const viewer = new C.CesiumWidget(holder, {
      baseLayer: new C.ImageryLayer(base),
      baseLayerPicker: false,
      skyBox: false,
      skyAtmosphere: new C.SkyAtmosphere(),
      requestRenderMode: true,
      maximumRenderTimeChange: Infinity,
      showRenderLoopErrors: false,
      contextOptions: { webgl: { alpha: true } },
      targetFrameRate: 40,
      msaaSamples: 1,
    });
    const { scene, camera } = viewer;
    scene.backgroundColor = C.Color.TRANSPARENT;
    scene.globe.baseColor = C.Color.fromCssColorString('#0b3044');
    scene.globe.showGroundAtmosphere = true;
    scene.globe.maximumScreenSpaceError = 1.6;
    scene.screenSpaceCameraController.enableTilt = false;
    scene.screenSpaceCameraController.minimumZoomDistance = 20000;
    scene.screenSpaceCameraController.maximumZoomDistance = 38000000;
    scene.screenSpaceCameraController.enableLook = false;
    const addLayer = (url, credit) => {
      const p = new C.UrlTemplateImageryProvider({
        url,
        maximumLevel: 15,
        credit: new C.Credit(credit, true),
      });
      p.errorEvent.addEventListener(() => {});
      return scene.imageryLayers.addImageryProvider(p);
    };
    const satellite = addLayer(ESRI_TILES, ESRI_IMAGERY_CARD_CREDIT);
    satellite.brightness = 0.9;
    satellite.saturation = 0.85;
    const places = addLayer(
      ESRI_PLACES_TILES,
      'Esri, HERE, Garmin, © OpenStreetMap contributors',
    );

    places.show = false;
    const loc = new Map();
    const scratch = new C.Cartesian3();
    engine = {
      project(lon, lat) {
        const key = lon + ',' + lat;
        if (!loc.has(key)) loc.set(key, C.Cartesian3.fromDegrees(lon, lat));
        const pt = loc.get(key);
        C.Cartesian3.subtract(camera.positionWC, pt, scratch);
        if (C.Cartesian3.dot(scratch, pt) < 0) return;
        const screen = C.SceneTransforms.worldToWindowCoordinates(scene, pt);
        return screen ? [screen.x, screen.y] : null;
      },
      fly(v, instant) {
        camera.cancelFlight();
        const destination = C.Cartesian3.fromDegrees(v.lon, v.lat, v.height);
        if (instant || matchMedia('(prefers-reduced-motion: reduce)').matches)
          camera.setView({ destination });
        else camera.flyTo({ destination, duration: 1.15 });
        scene.requestRender();
      },
      zoom(f) {
        camera.cancelFlight();
        const height = camera.positionCartographic.height;
        camera.zoomIn(height - clamp(height / f, 20000, 38000000));
        scene.requestRender();
      },
    };
    scene.postRender.addEventListener(() => {
      const show = camera.positionCartographic.height < 4600000;
      if (show !== places.show) {
        places.show = show;
        scene.requestRender();
      }
      paint();
    });
    scene.renderError.addEventListener(() => {
      viewer.useDefaultRenderLoop = false;
      fallback();
    });
    const resize = new ResizeObserver(() => {
      viewer.resize();
      scene.requestRender();
    });
    resize.observe(root);
    onMode('3D');
    setView(chosen, true);
  }
  start().catch(fallback);
  return {
    set(points, features, selected) {
      entries = points;
      areas = features;
      focus = selected;
      tag = null;
      paint();
    },
    fly: setView,
    home() {
      setView(null);
    },
    zoom(f) {
      engine?.zoom(f);
    },
  };
}
