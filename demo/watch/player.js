// Chapter boundaries are in seconds and match the MP4, including half-seconds.
const chapters = [
  [
    0,
    'Globe layers',
    'Pick a flight over Europe and follow its altitude and speed.',
  ],
  [
    22,
    'Street traffic',
    'See simulated cars travel along streets mapped by OpenStreetMap in Austin.',
  ],
  [
    35,
    'Public transit',
    'Select a train in Boston to see its route and transit updates.',
  ],
  [42, 'Commuter rail', 'Zoom out to follow commuter trains around New York.'],
  [
    47.5,
    'Bike share',
    'Check the available bikes and empty docks at a Manhattan station.',
  ],
  [54, 'Road cameras', 'Open a traffic camera image in San Francisco.'],
  [60.5, 'Subsea cables', 'Trace the internet cables crossing the Atlantic.'],
  [67, 'Wind forecast', 'Follow the wind forecast over the ocean.'],
  [73, 'Satellite clouds', 'Switch to satellite imagery to see cloud cover.'],
  [78, 'Rain radar', 'Use radar to locate rainfall.'],
  [
    83,
    'Cyclone tracks',
    'Read a tropical storm advisory and follow the projected path.',
  ],
  [
    89,
    'Earthquakes',
    'Inspect the magnitude and depth of a recent earthquake.',
  ],
  [95, 'Satellites', 'Follow the International Space Station in orbit.'],
  [
    103,
    'Conflict map',
    'Explore a week of reports and trace a story back to its publisher.',
  ],
  [127.5, 'Territory', 'Compare dated map estimates for Ukraine and Sudan.'],
  [
    154.5,
    'Global monitor',
    'Compare a city-level news report with a measured earthquake epicenter.',
  ],
  [
    178.5,
    'Strategy library',
    'Find a case about energy and jobs in India and check the transcript.',
  ],
  [
    198,
    'Local analyst',
    'Ask a local model for a counterexample and a way to test an idea.',
  ],
  [
    216.5,
    'Trade simulator',
    'Change trade barriers between India and the United States and compare outcomes.',
  ],
  [
    240,
    'Forecast tracker',
    'Save the assumptions behind a forecast and set a date to review it.',
  ],
  [
    258.5,
    'Source code',
    'Find the code and local setup instructions on GitHub.',
  ],
];

const video = document.querySelector('video');
const play = document.querySelector('#play');
const list = document.querySelector('ol');
const copy = document.querySelector('#copy');
const link = document.querySelector('#link');
const position = document.querySelector('#position');
const digits = (n) => String(n).padStart(2, '0');
let current = -1;
let resetCopy;

function startPlaying() {
  video.play().catch(() => {
    // A native play gesture may still be needed on mobile.
    play.hidden = !!video.error || !video.paused;
  });
}

function seek(seconds) {
  video.currentTime = seconds;
  highlight(seconds);
}

const buttons = chapters.map(([seconds, title], index) => {
  const li = document.createElement('li');
  const button = document.createElement('button');
  const number = document.createElement('span');
  const time = document.createElement('time');
  number.className = 'number';
  number.textContent = digits(index + 1);
  number.setAttribute('aria-hidden', 'true');
  time.dateTime = `PT${seconds}S`;
  time.textContent = `${Math.floor(seconds / 60)}:${digits(Math.floor(seconds % 60))}`;
  button.type = 'button';
  button.append(number, title, time);
  button.addEventListener('click', () => {
    seek(seconds);
    startPlaying();
    if (video.getBoundingClientRect().top < 0) {
      video.scrollIntoView({ block: 'start' });
    }
  });
  li.append(button);
  list.append(li);
  return button;
});

function highlight(seconds) {
  const index = chapters.findLastIndex(([start]) => start <= seconds);
  if (index === current || index < 0) return;
  buttons[current]?.removeAttribute('aria-current');
  current = index;
  const [, title, text] = chapters[index];
  const button = buttons[index];
  button.setAttribute('aria-current', 'true');
  position.textContent = `Chapter ${digits(index + 1)} / ${chapters.length}`;
  document.querySelector('#title').textContent = title;
  document.querySelector('#description').textContent = text;
  link.hidden = true;
  // Follow playback inside the list only. Let visitors browse ahead undisturbed.
  if (!list.matches(':hover') && !list.querySelector(':focus-visible')) {
    const row = button.getBoundingClientRect();
    const box = list.getBoundingClientRect();
    if (row.bottom > box.bottom || row.top < box.top) {
      list.scrollTop += row.top - box.top - (box.height - row.height) / 2;
    }
  }
}

function seekFromLink() {
  const seconds = Number(new URLSearchParams(location.hash.slice(1)).get('t'));
  if (Number.isFinite(seconds) && seconds >= 0 && seconds < 268) seek(seconds);
}

copy.addEventListener('click', async () => {
  const url = new URL(location.href);
  url.hash = `t=${chapters[current][0]}`;
  try {
    await navigator.clipboard.writeText(url.href);
    const label = copy.querySelector('span');
    label.textContent = 'Link copied';
    clearTimeout(resetCopy);
    resetCopy = setTimeout(
      () => (label.textContent = 'Copy chapter link'),
      1900,
    );
  } catch {
    link.value = url.href;
    link.hidden = false;
    link.select();
  }
});

function showError() {
  document.querySelector('#failure').hidden = false;
  play.hidden = true;
}
document.querySelector('.chapters').hidden = false;
document.querySelector('.current').hidden = false;
document.querySelector('#count').textContent = chapters.length;
play.hidden = !video.paused;
play.addEventListener('click', startPlaying);
video.addEventListener('play', () => (play.hidden = true));
video.addEventListener('ended', () => (play.hidden = false));
video.addEventListener('timeupdate', () => highlight(video.currentTime));
video.addEventListener('error', showError);
window.addEventListener('hashchange', seekFromLink);
highlight(video.currentTime);
if (location.hash) seekFromLink();
if (video.error) showError();
