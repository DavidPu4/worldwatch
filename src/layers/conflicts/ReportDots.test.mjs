import '../../testSupport/registerDom.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { createApp, h, nextTick, shallowRef } from 'vue';
import ReportDots from './ReportDots.vue';

test('each dot selects its own place and the two pagers keep article counts and citations distinct', async (t) => {
  const host = document.body.appendChild(document.createElement('div'));
  const first = {
    lat: 0,
    lon: 0,
    code: 'XX',
    place: 'First area',
    precision: 'region',
  };
  const second = {
    lat: 0,
    lon: 3,
    code: 'XX',
    place: 'Second city',
    precision: 'city',
  };
  const article = {
    ...first,
    locations: [first, second],
    id: 'one',
    time: Date.now(),
    publisher: 'Example',
    title: 'One story with two places',
    category: 'Civilian impact',
    url: 'https://example.org/story',
    telegramUrl: 'https://t.me/Example_News/123',
  };
  const original = {
    ...second,
    id: 'two',
    time: article.time,
    publisher: 'Telegram',
    title: 'Another story',
    category: article.category,
    url: 'https://t.me/Example_News/456',
    telegramUrl: 'https://t.me/Example_News/456',
  };
  const reports = [article, original];
  const selected = shallowRef();
  const compact = shallowRef(false);
  let frame,
    fly,
    right = 510;
  const renderer = {
    canvas: {
      getBoundingClientRect: () => ({
        left: 0,
        top: 0,
        width: 800,
        height: 650,
      }),
    },
    query: {
      project: (xyz) => ({ x: xyz.y > 0 ? right : 200, y: 350 }),
      isOccluded: () => false,
    },
    frame: {
      on(_, render) {
        frame = render;
        return () => {
          frame = null;
        };
      },
    },
  };
  const app = createApp({
    render: () =>
      h(ReportDots, {
        reports,
        renderer,
        now: Date.now(),
        selected: selected.value,
        compact: compact.value,
        onSelect(value, shouldFly = true) {
          selected.value = value;
          fly = shouldFly;
        },
        onDismiss() {
          selected.value = undefined;
        },
      }),
  });
  app.mount(host);
  t.after(async () => {
    app.unmount();
    host.remove();
    await window.happyDOM.abort();
    assert.equal(frame, null);
  });
  await nextTick();
  const find = (selector) => host.querySelector(selector);
  const click = async (label) => {
    const control = find('button[aria-label="' + label + '"]');
    assert.ok(control, label);
    control.click();
    await nextTick();
  };
  assert.equal(host.querySelectorAll('.cm-dot').length, 2);
  find('.cm-dot[aria-label^="Second city"]').click();
  await nextTick();
  assert.equal(selected.value.id, 'one');
  assert.equal(selected.value.place, second.place);
  assert.equal(find('.cm-popover h3').textContent, second.place);
  assert.equal(find('.cm-dot[aria-pressed="true"]').style.left, '510px');
  assert.match(find('.cm-precision').textContent, /City estimate/);
  assert.equal(find('.cm-popover a').href, article.url);
  assert.equal(find('.cm-telegram-link').href, article.telegramUrl);
  assert.equal(find('.cm-telegram-link').target, '_blank');
  assert.equal(find('.cm-telegram-link').rel, 'noopener noreferrer');

  right = 228;
  frame();
  await nextTick();
  assert.equal(host.querySelectorAll('.cm-dot').length, 1);
  compact.value = true;
  await nextTick();
  assert.equal(host.querySelectorAll('.cm-dot').length, 2);
  assert.equal(find('.cm-dot[aria-pressed="true"]').style.left, '228px');
  compact.value = false;
  await nextTick();
  assert.equal(host.querySelectorAll('.cm-dot').length, 1);

  right = 215;
  frame();
  await nextTick();
  assert.equal(host.querySelectorAll('.cm-dot').length, 1);
  assert.equal(find('.cm-dot span').textContent, '2');
  assert.equal(find('.cm-anchor').style.left, '215px');
  assert.match(find('.cm-popover').textContent, /2 of 2 places/);
  await click('Previous place in this report');
  assert.equal(fly, true);
  assert.equal(find('.cm-anchor').style.left, '200px');
  assert.equal(find('.cm-popover h3').textContent, first.place);
  await click('Next place in this report');
  assert.equal(find('.cm-anchor').style.left, '215px');
  assert.equal(selected.value.id, article.id);

  await click('Next report here');
  assert.equal(fly, false);
  assert.equal(selected.value.id, original.id);
  assert.equal(find('.cm-telegram-link'), null);
  assert.equal(find('.cm-popover a').href, original.url);
  assert.equal(find('[aria-label="Next place in this report"]'), null);
  await click('Previous report here');
  assert.equal(selected.value.id, article.id);
  await click('Close report');
  assert.equal(find('.cm-popover'), null);
});
