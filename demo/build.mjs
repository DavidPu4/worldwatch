import { build } from 'vite';
import vue from '@vitejs/plugin-vue';
import { fileURLToPath } from 'node:url';
import { cp, stat, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { snapshot } from './data/snapshot.mjs';
import { hazards } from './feeds.js';
import earth from '../src/data/local_data/natural_earth/populated_places.json' with { type: 'json' };
import { areaAt } from '../server/providers/news/areas.js';

// A separate Vite root keeps local provider configuration and device APIs off Pages.
const root = fileURLToPath(new URL('.', import.meta.url));
const base = resolve(root, '..');
const dest = resolve(base, 'output/portfolio-site/worldwatch');
const media = resolve(base, 'output/pages-media');
const copy = (src, to) =>
  cp(resolve(base, src), resolve(dest, to), { recursive: true });
await build({
  configFile: false,
  root,
  base: './',
  envDir: false,
  publicDir: false,
  plugins: [
    vue(),
    {
      name: 'worldwatch-public-rss',
      enforce: 'pre',
      // The local resolver reads country polygons from disk. The browser only
      // needs their country codes for a finite set of Natural Earth city labels.
      resolveId(id, importer = '') {
        importer = importer.replaceAll('\\', '/');
        if (
          id === './news/areas.js' &&
          importer.endsWith('/predictiveWorldNews.js')
        )
          return '\0worldwatch:city-country';
        if (
          id === '../common/http.js' &&
          importer.endsWith('/news/upstream.js')
        )
          return resolve(base, 'src/sources/httpBody.js');
      },
      load(id) {
        if (id !== '\0worldwatch:city-country') return;
        const lookup = {};
        for (const [, lat, lon, rank, population] of earth.places) {
          if (rank <= 3 && population >= 10)
            lookup[[lat, lon]] = areaAt(lat, lon)?.code;
        }
        return (
          'const codes=' +
          JSON.stringify(lookup) +
          '; export function areaAt(lat,lon){return {code:codes[[lat,lon]]}}'
        );
      },
    },
  ],
  build: {
    outDir: dest,
    emptyOutDir: false,
    sourcemap: false,
    assetsDir: 'app',
  },
});
const cs = 'node_modules/cesium/Build/Cesium/';
await Promise.all([
  ...['Workers', 'Widgets', 'Assets', 'ThirdParty', 'Cesium.js'].map((file) =>
    copy(cs + file, 'cesium/' + file),
  ),
  copy('node_modules/cesium/LICENSE.md', 'cesium/LICENSE.txt'),
  copy('node_modules/cesium/ThirdParty.json', 'cesium/ThirdParty.json'),
  copy('node_modules/vue/LICENSE', 'vue-license.txt'),
  copy('public/icons/icon-192.png', 'icons/icon-192.png'),
  copy('THIRD_PARTY_NOTICES.md', 'notices.txt'),
  copy('demo/watch', 'watch'),
  copy('src/layers/conflicts/territories.json', 'territories.json'),
  writeFile(resolve(dest, '.nojekyll'), ''),
]);
async function data(name, load) {
  const output = resolve(dest, name + '.json');
  try {
    const result = await load();
    if (!result.events.length) throw new Error('Empty data');
    await writeFile(output, JSON.stringify(result));
    console.log(name, result.events.length);
  } catch (e) {
    if (!(await stat(output).catch(() => null))) throw e;
    console.warn(name, 'retaining the previous dated snapshot', e.message);
  }
}
if (!process.argv.includes('--ui-only')) {
  await Promise.all([
    data('reports', snapshot),
    data('hazards', async () => ({
      updatedAt: Date.now(),
      events: (
        await Promise.allSettled(['quake', 'nature'].map(hazards))
      ).flatMap((r) => r.value || []),
    })),
    copy(resolve(media, 'Worldwatch.mp4'), 'watch/Worldwatch.mp4'),
    copy(resolve(media, 'poster.jpg'), 'watch/poster.jpg'),
    copy(
      'output/worldwatch-demo/Worldwatch-Portfolio.vtt',
      'watch/Worldwatch.vtt',
    ),
  ]);
}
console.log('Pages site ready at', dest);
