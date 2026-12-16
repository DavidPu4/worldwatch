import assert from 'node:assert/strict';
import test from 'node:test';
import {
  resolveConflictPlace as resolve,
  resolveConflictPlaces as resolveAll,
} from './conflictPlaces.js';

function check(title, name, code, precision = 'city', hint = '') {
  const place = resolve(title, hint);
  assert.ok(place, title);
  assert.ok(
    place.place.startsWith(name + ', '),
    title + ' resolved to ' + place.place,
  );
  assert.equal(place.code, code, title);
  assert.equal(place.precision, precision, title);
  for (const [value, limit] of [
    [place.lat, 90],
    [place.lon, 180],
  ]) {
    assert.ok(Math.abs(value) <= limit, title);
    assert.equal(value * 10, Math.round(value * 10), title);
  }
}

test('uses the named scene, ignoring the speaker, actor and publication', () => {
  check('Moscow says attack in Kyiv damaged homes', 'Kyiv', 'UA');
  check('Moscow hit Odesa overnight, says the Kyiv Independent', 'Odesa', 'UA');
  check('Kyiv reports three injured after attacks on Kherson', 'Kherson', 'UA');
  check('Kyiv Post: Russian strikes hit Kryvyi Rih', 'Kryvyi Rih', 'UA');
  check('Residents report explosions in Tehran', 'Tehran', 'IR');
  check('Kharkiv under attack, residents flee', 'Kharkiv', 'UA');
  check('Russian attacks on Ukraine’s northeastern city of Sumy', 'Sumy', 'UA');
  check('Moscow hit by attack, Kyiv says', 'Moscow', 'RU');
  check('Attack on Taganrog damages homes', 'Taganrog', 'RU');
});

test('supports Ukrainian inflections and separates administrative areas from cities', () => {
  for (const [headline, name] of [
    ['У Києві пролунали вибухи', 'Kyiv'],
    ['Атака на Одесу: є поранені', 'Odesa'],
    ['Росіяни обстріляли Харків', 'Kharkiv'],
    ['Вибухи у Словʼянську', 'Sloviansk'],
    ['Удар по Кривому Рогу', 'Kryvyi Rih'],
    ['Після обстрілу у Львові є поранені', 'Lviv'],
    ['У Запоріжжі пошкоджено будинки', 'Zaporizhzhia'],
    ['Поранені в Івано-Франківську', 'Ivano-Frankivsk'],
  ])
    check(headline, name, 'UA');
  for (const [headline, name] of [
    ['На Херсонщині через обстріли постраждали люди', 'Kherson'],
    ['У Київській області є поранені', 'Kyiv'],
    ['Вибухи у Запорізькій області', 'Zaporizhzhia'],
    ['Удар по Донеччині', 'Donetsk'],
    ['Homes damaged in Zaporizhzhia district', 'Zaporizhzhia'],
    ['Three injured in attack on Zaporizhzhia Oblast', 'Zaporizhzhia'],
    ['Russian strike injures one person in Sumy region', 'Sumy'],
    ['Strikes wound 21 in Dnipro Region', 'Dnipropetrovsk'],
  ])
    check(headline, name + ' Oblast', 'UA', 'region');
  check('Explosions in Oryol region', 'Oryol Oblast', 'RU', 'region');
});

test('distinguishes cities and regions across feeds and variant spellings', () => {
  check(
    'Israeli strike kills one in central Gaza',
    'Gaza Strip',
    'PS',
    'region',
  );
  check('Attack on Gaza City', 'Gaza City', 'PS');
  check('One wounded in Khan Younis', 'Khan Yunis', 'PS');
  check('Raid in the occupied West Bank', 'West Bank', 'PS', 'region');
  check(
    'Attack damages house in southern Lebanon',
    'South Lebanon',
    'LB',
    'region',
  );
  check('Two killed in Khuzestan province', 'Khuzestan', 'IR', 'region');
  check('Taiz: Death and injury toll from shelling rises', 'Taiz', 'YE');
  check('Three wounded in Sa’ada', 'Saada', 'YE');
  check('Clashes in Sana’a', 'Sanaa', 'YE');
  check(
    'Insecurity displaces 300 in Sudan’s Gedaref state',
    'Gedaref',
    'SD',
    'region',
  );
  check('Families displaced in West Kordofan', 'West Kordofan', 'SD', 'region');
  check('Violence in North Kivu', 'North Kivu', 'CD', 'region');
  check('Clashes in Goma', 'Goma', 'CD');
  check('Clashes in El-Fasher', 'El Fasher', 'SD');
  check('Families flee after fighting in Mogadishu', 'Mogadishu', 'SO');
  check('Fighting in Rakhine State', 'Rakhine', 'MM', 'region');
  check('One killed in Port-au-Prince', 'Port-au-Prince', 'HT');
});

test('country hints constrain ambiguous names without creating a location', () => {
  assert.equal(resolve('Fighting in Tripoli'), null);
  check('Fighting in Tripoli', 'Tripoli', 'LY', 'city', 'LY');
  check('Fighting in Tripoli', 'Tripoli', 'LB', 'city', 'lb');
  assert.equal(resolve('Six dead in Rafah'), null);
  check('Six dead in Rafah', 'Rafah', 'PS', 'city', 'PS');
  assert.equal(resolve('Attack on Tehran', 'UA'), null);
  assert.equal(resolve('Strike in Kyiv', 'Ukraine'), null);
  assert.equal(resolve('Attack in the capital', 'UA'), null);
});

test('abstains on multiple reported locations, even with a hint', () => {
  for (const title of [
    'Attacks on Ukraine’s Kyiv and Odesa',
    'Attacks in Tehran and several other cities',
    'Attack on Gaza and Israel',
    'Kyiv and Odesa hit by attack',
    'Clashes in West Kordofan and Blue Nile',
    'Attacks in Kyiv, Sumy and Kherson',
    'У Києві та Харкові пролунали вибухи',
    'Після атаки на Київ постраждали й у Сумах',
    'Fighting in Kyiv. Deaths also reported in Moscow.',
    'Strike in Kherson, blast in Kharkiv',
    'Attacks in Kyiv and in Moscow',
  ])
    assert.equal(resolve(title), null, title);
  assert.equal(resolve('Attacks in Kyiv and in Moscow', 'UA'), null);
});

test('abstains on institutions, publishers, unknown places and unlocated stories', () => {
  for (const title of [
    '',
    null,
    {},
    'a'.repeat(5000),
    'Attack in Sudanese capital',
    'The Kyiv Independent reports four people injured',
    'Attack reported by Moscow Times',
    'Officials in Kyiv report an attack abroad',
    'Residents in Tehran report attacks abroad',
    'Attack damages homes in unknown village. Talks continue in Kyiv.',
    'After attack on unknown village, officials met in Kyiv.',
    'Two injured in strike, ministers in Kyiv respond',
    'Moscow claims attack on Ukraine',
    'KYIV (Reuters) — attack on Ukrainian homes',
    'Reporting from Kyiv on attacks elsewhere',
    'Kyiv: Moscow reports a deadly strike',
    'Attack in Kyivskyi district',
    'Clashes in Paris, Texas',
    'Attack in Odesa County',
    'Clashes in London, Ontario',
    'Kyiv and Moscow exchange accusations after attacks',
    'Talks in Kyiv about a ceasefire',
    'Air raid alerts issued across Ukraine',
    'Attack reported near Kherson',
  ])
    assert.equal(resolve(title), null, String(title).slice(0, 100));
});

function namesFor(title, hint) {
  return resolveAll(title, hint).map(
    (location) => location.place.split(',')[0],
  );
}

test('returns one complete, ordered list of places under a shared event', () => {
  const title = 'Homes damaged in Kyiv, Odesa and Dnipro';
  assert.equal(resolve(title), null);
  assert.deepEqual(namesFor(title), ['Kyiv', 'Odesa', 'Dnipro']);
  assert.deepEqual(namesFor('Attacks in Kyiv and Odesa damage homes'), [
    'Kyiv',
    'Odesa',
  ]);
  assert.deepEqual(
    namesFor(
      'Russia attacks Zaporizhzhia again: public transport and city centre hit, several injured',
    ),
    ['Zaporizhzhia'],
  );
  assert.deepEqual(namesFor('Strike hits Kyiv, homes damaged'), ['Kyiv']);
  assert.deepEqual(namesFor('In Kyiv, 4 killed in attack'), ['Kyiv']);
  assert.deepEqual(namesFor('Clashes reported in Goma, Bukavu, and Beni'), [
    'Goma',
    'Bukavu',
    'Beni',
  ]);
  assert.deepEqual(namesFor('Fighting in Khartoum and in West Kordofan'), [
    'Khartoum',
    'West Kordofan',
  ]);
  assert.deepEqual(
    namesFor('Clashes reported in West Kordofan and Blue Nile.'),
    ['West Kordofan', 'Blue Nile'],
  );
  assert.deepEqual(namesFor('Kyiv and Odesa were hit by attacks'), [
    'Kyiv',
    'Odesa',
  ]);
  assert.deepEqual(
    namesFor('Moscow reports homes damaged in Kyiv and Odesa overnight'),
    ['Kyiv', 'Odesa'],
  );
  assert.deepEqual(namesFor('Clashes in Kyiv and Kyiv Region'), [
    'Kyiv',
    'Kyiv Oblast',
  ]);
  assert.deepEqual(namesFor('Clashes reported in Gaza and the West Bank'), [
    'Gaza Strip',
    'West Bank',
  ]);
  assert.deepEqual(namesFor('Homes damaged in Kyiv, Odesa and Sumy regions'), [
    'Kyiv Oblast',
    'Odesa Oblast',
    'Sumy Oblast',
  ]);
});

test('recognizes Ukrainian lists reporting earlier harm to residents and homes', () => {
  assert.deepEqual(namesFor('У Києві, Одесі та Дніпрі пошкоджено будинки'), [
    'Kyiv',
    'Odesa',
    'Dnipro',
  ]);
  assert.deepEqual(namesFor('На Сумщині й Харківщині постраждали люди'), [
    'Sumy Oblast',
    'Kharkiv Oblast',
  ]);
  assert.deepEqual(namesFor('Поранено людей у Харкові та в Одесі'), [
    'Kharkiv',
    'Odesa',
  ]);
  assert.deepEqual(
    namesFor('У Львові та Івано-Франківську після обстрілу пошкоджено оселі'),
    ['Lviv', 'Ivano-Frankivsk'],
  );
});

test('never infers missing members or assigns places to unrelated claims', () => {
  for (const title of [
    'Clashes in West Kordofan or Blue Nile',
    'Clashes in Goma, North Kivu',
    'Clashes in Odesa, Unknownville',
    'Clashes in Unknownville and in Odesa',
    'Homes damaged in Kyiv and several unknown villages',
    'Homes damaged in Kyiv, Unknownplace and Dnipro',
    'Clashes in Beirut and Tripoli',
    'Clashes reported in Kyiv and Moscow',
    'Officials in Kyiv and Odesa report attacks abroad',
    'Kyiv and Odesa officials comment on attacks elsewhere',
    'After clashes, talks held in Goma and Bukavu',
    'Homes damaged in Kyiv while officials in Odesa speak',
    'Kyiv and Odesa discuss attacks',
    'Fighting in Kyiv. Violence in Odesa.',
    'Homes damaged in Kyiv and Odesa, talks in Dnipro',
    'Homes damaged in Kyiv and Odesa and other locations',
    'Homes damaged in Kyiv and Odesa districts',
    'Air raid alerts issued in Kyiv and Odesa',
    'Officials warn of attacks in Kyiv and Odesa',
    'У Києві та Одесі загроза атаки',
    'У Києві та Одесі повідомили про пошкодження в іншому місті',
    'На Сумщині та Харківщині можуть постраждати люди',
    'Clashes in Kyiv and Odesa; officials met in Kherson',
    'Homes damaged in Kyiv, Odesa and Dnipro, but no one was hurt',
    '',
    null,
    {},
    'x'.repeat(4001),
  ])
    assert.deepEqual(resolveAll(title), [], String(title).slice(0, 100));
});

test('returns copies, applies hints to every name and bounds list size', () => {
  const title = 'Clashes in Beirut and Tripoli';
  assert.deepEqual(namesFor(title, 'lb'), ['Beirut', 'Tripoli']);
  assert.deepEqual(resolveAll(title, 'LY'), []);
  assert.deepEqual(resolveAll(title, 'Lebanon'), []);
  assert.deepEqual(resolveAll('Clashes in Goma'), [resolve('Clashes in Goma')]);
  const aliases = 'Homes damaged in Kyiv, Kiev and Odesa';
  const result = resolveAll(aliases);
  assert.equal(result.length, 2);
  result[0].place = 'changed';
  assert.deepEqual(namesFor(aliases), ['Kyiv', 'Odesa']);
  const eight =
    'Homes damaged in Kyiv, Odesa, Dnipro, Kherson, Sumy, Kharkiv, Lviv, Poltava';
  assert.equal(resolveAll(eight).length, 8);
  assert.deepEqual(resolveAll(eight + ' and Chernihiv'), []);
});
