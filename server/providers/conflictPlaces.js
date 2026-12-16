import { countries } from '../../src/predictive/evidence.js';

// Offline news labels, not incident coordinates. These are a small allowlist
// of public Wikidata city names (CC0) and Natural Earth labels from the local
// packs, rounded to 0.1 degree. Avoid indexing camps, facilities, subdivisions
// of cities, or ambiguous English words from the full settlement database.
// Each line: ISO2, latitude, longitude, preferred name | alternate spellings.
const cities = `
UA 50.5 30.5 Kyiv|Kiev|Київ|Києві|Києва|Києву|Києвом
UA 50.0 36.2 Kharkiv|Kharkov|Харків|Харкові|Харкова|Харкову|Харковом
UA 46.5 30.7 Odesa|Odessa|Одеса|Одесі|Одесу|Одеси|Одесою
UA 48.5 35.0 Dnipro|Дніпро|Дніпра|Дніпрі|Дніпру
UA 49.8 24.0 Lviv|Львів|Львова|Львові|Львову
UA 46.6 32.6 Kherson|Херсон|Херсоні|Херсона|Херсону
UA 50.9 34.8 Sumy|Суми|Сумах|Сум|Сумам
UA 48.0 37.8 Donetsk|Донецьк|Донецьку|Донецька
UA 48.6 39.3 Luhansk|Lugansk|Луганськ|Луганську|Луганська
UA 47.9 35.1 Zaporizhzhia|Zaporizhia|Zaporozhye|Zaporizhzhya|Запоріжжя|Запоріжжі|Запоріжжю
UA 47.0 32.0 Mykolaiv|Nikolaev|Миколаїв|Миколаєві|Миколаєва|Миколаєву
UA 51.5 31.3 Chernihiv|Чернігів|Чернігові|Чернігова|Чернігову
UA 49.4 32.1 Cherkasy|Черкаси|Черкасах|Черкас
UA 49.6 34.6 Poltava|Полтава|Полтаві|Полтаву|Полтави
UA 49.2 28.5 Vinnytsia|Вінниця|Вінниці|Вінницю
UA 49.4 27.0 Khmelnytskyi|Хмельницький|Хмельницькому|Хмельницького
UA 48.3 25.9 Chernivtsi|Чернівці|Чернівцях|Чернівців
UA 49.6 25.6 Ternopil|Тернопіль|Тернополі|Тернополя
UA 48.5 32.3 Kropyvnytskyi|Кропивницький|Кропивницькому|Кропивницького
UA 50.3 28.7 Zhytomyr|Житомир|Житомирі|Житомира
UA 48.9 24.7 Ivano-Frankivsk|Івано-Франківськ|Івано-Франківську|Івано-Франківська
UA 50.6 26.3 Rivne|Рівне|Рівному|Рівного
UA 50.7 25.3 Lutsk|Луцьк|Луцьку|Луцька
UA 48.6 22.3 Uzhhorod|Ужгород|Ужгороді|Ужгорода
UA 47.9 33.4 Kryvyi Rih|Kryviy Rih|Кривий Ріг|Кривому Розі|Кривого Рогу|Кривому Рогу
UA 47.1 37.6 Mariupol|Маріуполь|Маріуполі|Маріуполя
UA 48.7 37.6 Kramatorsk|Краматорськ|Краматорську|Краматорська
UA 48.9 37.6 Sloviansk|Slavyansk|Слов'янськ|Слов'янську|Слов'янська
UA 48.3 37.2 Pokrovsk|Покровськ|Покровську|Покровська
UA 48.5 37.7 Kostiantynivka|Kostyantynivka|Костянтинівка|Костянтинівці|Костянтинівку
UA 49.7 37.6 Kupiansk|Kupyansk|Куп'янськ|Куп'янську|Куп'янська
UA 48.6 38.0 Bakhmut|Бахмут|Бахмуті|Бахмута
UA 47.6 34.4 Nikopol|Нікополь|Нікополі|Нікополя|Нікополю
UA 49.1 33.4 Kremenchuk|Кременчук|Кременчуці|Кременчука
UA 46.8 35.4 Melitopol|Мелітополь|Мелітополі
UA 48.5 35.9 Pavlohrad|Павлоград|Павлограді
UA 49.2 37.3 Izium|Izyum|Ізюм|Ізюмі
UA 45.3 28.8 Izmail|Ізмаїл|Ізмаїлі
UA 50.5 30.2 Irpin|Ірпінь|Ірпені
UA 50.5 30.2 Bucha|Буча|Бучі|Бучу
UA 51.2 33.2 Konotop|Конотоп|Конотопі
UA 49.8 30.1 Bila Tserkva|Біла Церква|Білій Церкві
UA 44.6 33.5 Sevastopol|Севастополь|Севастополі
UA 44.9 34.1 Simferopol|Сімферополь|Сімферополі
UA 46.8 36.8 Berdiansk|Бердянськ|Бердянську
UA 49.0 37.8 Lyman|Лиман|Лимані
UA 50.5 30.8 Brovary|Бровари|Броварах
UA 48.9 38.5 Siverskodonetsk|Sievierodonetsk|Сіверськодонецьк
UA 48.9 38.4 Lysychansk|Лисичанськ|Лисичанську
UA 50.3 36.9 Vovchansk|Вовчанськ|Вовчанську
RU 55.8 37.6 Moscow|Москва|Москві|Москву|Москви
RU 50.6 36.6 Belgorod|Бєлгород|Бєлгороді
RU 51.7 36.2 Kursk|Курськ|Курську
RU 53 36.1 Oryol|Orel
RU 47.2 38.9 Taganrog
RU 53.2 34.4 Bryansk|Брянськ|Брянську
RU 60.0 30.3 Saint Petersburg|St Petersburg
RU 44.7 37.8 Novorossiysk
RU 47.2 39.7 Rostov-on-Don
RU 51.7 39.2 Voronezh
RU 45.0 39.0 Krasnodar
RU 43.3 45.7 Grozny
IL 32.1 34.8 Tel Aviv|Тель-Авів|Тель-Авіві
IL 32.8 35.0 Haifa
IL 31.7 34.6 Ashkelon
IL 31.3 34.8 Beersheba
IL 31.8 34.6 Ashdod
IL 29.6 35.0 Eilat
IL 32.7 35.3 Nazareth
PS 31.5 34.5 Gaza City|місті Газа|місто Газа
PS 31.3 34.3 Khan Yunis|Khan Younis|Khan Younes
PS 31.5 34.5 Jabalia|Jabaliya
PS 31.3 34.3 Rafah
PS 32.5 35.3 Jenin
PS 32.2 35.3 Nablus
PS 32.3 35.0 Tulkarm|Tulkarem
PS 31.4 34.4 Deir al-Balah
PS 31.5 35.1 Hebron
PS 31.9 35.2 Ramallah
PS 31.6 34.5 Beit Lahia
LB 33.9 35.5 Beirut|Бейрут|Бейруті
LB 34.0 36.2 Baalbek
LB 33.6 35.4 Sidon
LB 33.4 35.5 Nabatieh
LB 33.3 35.2 Tyre
LB 34.4 35.8 Tripoli
LY 32.9 13.2 Tripoli
LY 32.1 20.1 Benghazi
LY 32.8 22.6 Derna
SY 33.5 36.3 Damascus|Дамаск|Дамаску
SY 36.2 37.2 Aleppo
SY 35.9 36.6 Idlib
SY 35.1 36.8 Hama
SY 34.7 36.7 Homs
SY 35.5 35.8 Latakia
SY 35.3 40.1 Deir ez-Zor|Deir Ezzor
SY 36.0 39.0 Raqqa
SY 32.6 36.1 Daraa
IR 35.7 51.4 Tehran|Тегеран|Тегерані|Тегерана
IR 31.3 48.7 Ahvaz
IR 36.3 59.6 Mashhad
IR 32.7 51.7 Isfahan|Esfahan
IR 29.6 52.5 Shiraz
IR 35.8 51.0 Karaj
IR 38.1 46.3 Tabriz
IR 34.6 50.9 Qom
IR 30.3 57.1 Kerman
IR 34.3 47.1 Kermanshah
IR 27.2 56.3 Bandar Abbas
IQ 33.3 44.4 Baghdad|Багдад|Багдаді
IQ 36.2 44.0 Erbil|Irbil
IQ 36.3 43.1 Mosul
IQ 30.5 47.8 Basra
IQ 35.5 44.4 Kirkuk
IQ 35.5 45.4 Sulaymaniyah
IQ 33.4 43.8 Fallujah
YE 13.6 44.0 Taiz|Ta'izz
YE 15.3 44.2 Sanaa
YE 12.8 45.0 Aden
YE 14.8 43.0 Al Hudaydah|Hodeidah|Hudaydah|Hodeida
YE 15.5 45.3 Marib
YE 16.9 43.8 Saada|Sadah|Saadah
YE 14.0 44.2 Ibb
SA 24.6 46.7 Riyadh
SA 21.5 39.2 Jeddah
AE 25.3 55.3 Dubai
AE 24.5 54.4 Abu Dhabi
QA 25.3 51.5 Doha
JO 31.9 35.9 Amman
TR 41.0 29.0 Istanbul
TR 39.9 32.8 Ankara
TR 37.9 40.2 Diyarbakır
EG 30.0 31.2 Cairo
EG 31.2 29.9 Alexandria
EG 31.2 34.2 Rafah
SD 15.6 32.5 Khartoum
SD 15.7 32.5 Omdurman
SD 19.6 37.2 Port Sudan
SD 13.6 25.4 El Fasher|Al-Fashir|Al Fasher|El Fashir
SD 13.2 30.2 El-Obeid|Al Obeid
SD 12.1 24.9 Nyala
SD 13.4 22.4 Geneina|El Geneina
SD 15.4 36.4 Kassala
SD 13.2 32.7 Kosti
SS 4.9 31.6 Juba
SS 9.5 31.6 Malakal
CD -1.7 29.2 Goma
CD -3.4 29.1 Uvira
CD -2.5 28.9 Bukavu
CD 0.5 29.5 Beni
CD 1.6 30.2 Bunia
CD -4.3 15.3 Kinshasa
CD 0.1 29.3 Butembo
SO 2.0 45.3 Mogadishu
SO -0.4 42.5 Kismayo
SO 9.6 44.1 Hargeisa
ET 9.0 38.8 Addis Ababa
ET 13.5 39.5 Mekele|Mekelle
ET 11.6 37.4 Bahir Dar
ET 12.6 37.5 Gondar
ML 12.6 -8.0 Bamako
ML 16.3 -0.1 Gao
ML 16.8 -3.0 Timbuktu
ML 14.5 -4.2 Mopti
BF 12.4 -1.5 Ouagadougou
NE 13.5 2.1 Niamey
NG 6.4 3.4 Lagos
NG 9.1 7.5 Abuja
NG 11.8 13.2 Maiduguri
NG 12.0 8.5 Kano
NG 10.5 7.4 Kaduna
NG 9.9 8.9 Jos
NG 13.1 5.2 Sokoto
NG 13.0 7.6 Katsina
NG 4.8 7.0 Port Harcourt
KE -1.3 36.8 Nairobi
KE -4.0 39.7 Mombasa
TD 12.1 15.1 N'Djamena
CF 4.4 18.6 Bangui
MZ -13.0 40.5 Pemba
UG 0.3 32.6 Kampala
CM 3.9 11.5 Yaoundé
CM 4.0 9.7 Douala
RW -2.0 30.1 Kigali
ZA -26.2 28.0 Johannesburg
ZA -33.9 18.4 Cape Town
AF 34.5 69.2 Kabul
AF 31.6 65.7 Kandahar
AF 34.3 62.2 Herat
AF 34.4 70.5 Jalalabad
AF 36.7 68.9 Kunduz
AF 36.7 67.1 Mazar-i-Sharif
PK 33.7 73.0 Islamabad
PK 34.0 71.6 Peshawar
PK 24.9 67.0 Karachi
PK 31.6 74.3 Lahore
PK 30.2 67.0 Quetta
IN 28.6 77.2 New Delhi
IN 19.1 72.9 Mumbai
IN 34.1 74.8 Srinagar
BD 23.7 90.4 Dhaka
MM 16.8 96.2 Yangon
MM 22.0 96.1 Mandalay
MM 19.7 96.1 Naypyidaw
CN 39.9 116.4 Beijing
CN 31.2 121.5 Shanghai
TW 25.0 121.6 Taipei
KR 37.6 127.0 Seoul
KP 39.0 125.7 Pyongyang
JP 35.7 139.7 Tokyo
PH 14.6 121.0 Manila
TH 13.8 100.5 Bangkok
HT 18.5 -72.3 Port-au-Prince
CO 4.6 -74.1 Bogotá
CO 6.2 -75.6 Medellín
CO 3.4 -76.5 Cali
BR -22.9 -43.2 Rio de Janeiro
BR -23.6 -46.6 São Paulo
MX 19.4 -99.1 Mexico City
MX 32.5 -117.0 Tijuana
VE 10.5 -66.9 Caracas
EC -0.2 -78.5 Quito
EC -2.2 -79.9 Guayaquil
AM 40.2 44.5 Yerevan
AZ 40.4 49.8 Baku
GE 41.7 44.8 Tbilisi
FR 48.9 2.4 Paris
GB 51.5 -0.1 London
DE 52.5 13.4 Berlin
ES 40.4 -3.7 Madrid
BE 50.8 4.4 Brussels
PL 52.2 21.0 Warsaw
CZ 50.1 14.4 Prague
US 34.1 -118.2 Los Angeles
US 41.9 -87.6 Chicago
US 40.7 -74.0 New York City
AU -33.9 151.2 Sydney
`;

// Natural Earth admin-1 labels. Broad historical regions use the mean of
// constituent labels. West Kordofan (absent from this pack) uses the
// approximate state label from GeoNames https://www.geonames.org/408659.
const regions = `
UA 50.1 31 Kyiv Oblast|Київщина|Київська область|Kiev Oblast
UA 49.5 36.5 Kharkiv Oblast|Харківщина|Харківська область
UA 46 29.8 Odesa Oblast|Одещина|Одеська область|Odessa Oblast
UA 48.6 35 Dnipropetrovsk Oblast|Dnipro Oblast|Дніпропетровщина|Дніпропетровська область
UA 49.8 24 Lviv Oblast|Львівщина|Львівська область
UA 46.7 33.6 Kherson Oblast|Херсонщина|Херсонська область
UA 50.8 34.3 Sumy Oblast|Сумщина|Сумська область
UA 48.1 37.8 Donetsk Oblast|Донеччина|Донецька область
UA 48.9 39 Luhansk Oblast|Луганщина|Луганська область
UA 47.3 35.7 Zaporizhzhia Oblast|Zaporizhia Oblast|Запорізька область
UA 47.1 31.7 Mykolaiv Oblast|Миколаївщина|Миколаївська область
UA 51.3 32 Chernihiv Oblast|Чернігівщина|Чернігівська область
UA 49.2 31.2 Cherkasy Oblast|Черкащина|Черкаська область
UA 49.7 33.8 Poltava Oblast|Полтавщина|Полтавська область
UA 49 28.7 Vinnytsia Oblast|Вінниччина|Вінницька область
UA 49.6 27 Khmelnytskyi Oblast|Хмельниччина|Хмельницька область
UA 48.3 26.2 Chernivtsi Oblast|Буковина|Чернівецька область
UA 49.5 25.5 Ternopil Oblast|Тернопільщина|Тернопільська область
UA 48.4 31.8 Kirovohrad Oblast|Кіровоградщина|Кіровоградська область
UA 50.6 28.5 Zhytomyr Oblast|Житомирщина|Житомирська область
UA 48.7 24.6 Ivano-Frankivsk Oblast|Івано-Франківська область
UA 51 26.4 Rivne Oblast|Рівненщина|Рівненська область
UA 51.1 24.8 Volyn Oblast|Волинська область|Волині
UA 48.4 23.4 Zakarpattia Oblast|Закарпатська область|Закарпатті
UA 45.3 34.3 Crimea|Крим|Криму
UA 48.5 38.4 Donbas|Donbass|Донбас|Донбасі
RU 50.9 37.3 Belgorod Oblast|Бєлгородська область
RU 53.1 33.3 Bryansk Oblast|Брянська область
RU 51.7 36.3 Kursk Oblast|Курська область
RU 52.9 36.4 Oryol Oblast|Orel Oblast
RU 55.2 38.7 Moscow Oblast|Московська область
RU 48 41.3 Rostov Oblast|Ростовська область
RU 45.8 39.5 Krasnodar Krai|Krasnodar region
PS 31.4 34.4 Gaza Strip|Gaza|секторі Гази|сектор Гази|Газі
PS 32 35.3 West Bank|occupied West Bank
LB 33.3 35.3 South Lebanon|southern Lebanon
LB 34.4 36 North Lebanon|northern Lebanon
LB 34 36.1 Bekaa Valley|Beqaa Valley
IR 31.3 48.8 Khuzestan|Khuzistan
IR 27.6 56.3 Hormozgan
IR 27.4 61 Sistan and Baluchestan|Sistan and Balochistan
IR 35.5 51.7 Tehran Province
IR 33 52.4 Isfahan Province
IR 34.3 46.7 Kermanshah Province
IR 29.4 53.1 Fars Province
YE 13.4 43.7 Taiz Governorate|Taizz Governorate|Taiz province
YE 17 44 Saada Governorate|Saadah Governorate|Saada province
YE 14.9 43.2 Hodeidah Governorate|Hudaydah Governorate|Hodeida province
YE 15.4 45.3 Marib Governorate|Marib province
YE 16.4 48.9 Hadramawt|Hadramout
YE 14.9 44.2 Sanaa Governorate|Sanaa province
SY 35.9 36.7 Idlib Province|Idlib Governorate
SY 36 37.6 Aleppo Province|Aleppo Governorate
SY 32.8 36.9 Suwayda Province|Sweida Province|Sweida Governorate
IQ 33.2 41.5 Anbar|Al Anbar
SD 13.2 24.7 Darfur
SD 16.5 25.5 North Darfur|Northern Darfur
SD 11.4 24.6 South Darfur|Southern Darfur
SD 11 26.5 East Darfur|Eastern Darfur
SD 14.2 23.1 West Darfur|Western Darfur
SD 12.2 23.3 Central Darfur
SD 12.6 29.2 Kordofan
SD 14.5 29.6 North Kordofan|North Kordufan
SD 11.4 29.8 South Kordofan|South Kordufan
SD 11.8 28.3 West Kordofan|Western Kordofan|West Kordufan
SD 11.2 34.1 Blue Nile
SD 13.6 32.4 White Nile
SD 14 35 Gedaref|Gadarif|Gedarif
SD 14.7 33.3 Gezira|Al Jazirah|Al Jazeera State
SD 15.7 33 Khartoum State
SD 13.2 34.3 Sennar State
CD -0.7 28.6 North Kivu|Nord Kivu
CD -3.1 28.1 South Kivu|Sud Kivu
ET 14.1 38.2 Tigray
ET 11.7 38 Amhara
ET 7.6 40.2 Oromia
NG 12 13.2 Borno
NG 12 6.1 Zamfara
NG 8.9 9.6 Plateau State
NG 7.3 8.7 Benue
NG 10.3 7.4 Kaduna State
NG 12.3 11.6 Yobe
MM 20.3 93.6 Rakhine|Arakan
MM 25.8 97.3 Kachin
MM 21.5 98.2 Shan State
MM 23.7 95.2 Sagaing Region
PK 27.5 65.6 Balochistan|Baluchistan
PK 34.9 72.6 Khyber Pakhtunkhwa
PK 26.4 68.9 Sindh
SO 1.6 44.2 Lower Shabelle
SO 3 46.1 Middle Shabelle
SO 4.4 45.5 Hiran|Hiiraan
MZ -12.5 39.3 Cabo Delgado
`;

const fold = (s) =>
  s
    .normalize('NFC')
    .toLowerCase()
    .replace(/['’ʼ‘\x60]/gu, '')
    .replace(/[-‑–—]/gu, ' ')
    .replace(/\s+/gu, ' ')
    .trim();

const labels = new Map();
for (const [precision, rows] of [
  ['city', cities],
  ['region', regions],
]) {
  for (const row of rows.trim().split('\n')) {
    const [code, lat, lon, ...rest] = row.split(' ');
    const names = rest.join(' ').split('|');
    const location = {
      place: names[0] + ', ' + countries[code],
      code,
      precision,
      lat: +lat,
      lon: +lon,
    };
    function register(name) {
      const key = fold(name);
      if (!labels.has(key)) labels.set(key, []);
      labels.get(key).push(location);
    }
    for (const name of names) {
      register(name);
      if (name.endsWith(' Oblast')) {
        // Use only the parent oblast for eponymous Ukrainian districts.
        register(name.replace(/ Oblast$/, ' region'));
        if (code === 'UA') register(name.replace(/ Oblast$/, ' district'));
      }
      if (name.endsWith('а область')) {
        for (const suffix of ['ій області', 'ої області', 'у область'])
          register(name.replace(/а область$/, suffix));
      }
      if (name.endsWith('щина') || name.endsWith('чина')) {
        for (const ending of ['і', 'у', 'и'])
          register(name.slice(0, -1) + ending);
      }
    }
  }
}

// Longest name wins within a single span (e.g. Gaza City vs Gaza,
// West Kordofan vs Kordofan). No ASCII-only word boundaries on Cyrillic.
const keys = [...labels.keys()].sort((a, b) => b.length - a.length);
const names = new RegExp(
  '(?<![\\p{L}\\p{N}])(?:' + keys.join('|') + ')(?![\\p{L}\\p{N}])',
  'gu',
);
const event =
  /\b(?:attack\w*|air ?strikes?|strikes?|struck|hits?|pounds?|pounded|shell\w*|blast\w*|explos\w*|bomb\w*|raid\w*|fighting|clash\w*|violence|gunfire|under fire|displac\w*|wound\w*|injur\w*|hurt|kill\w*|dead|deaths?|casualties|damag\w*|destroy\w*|evacuat\w*|bloodshed|massacre\w*|fled|flee\w*|insecurity|blackouts?|power outages?|without (?:water|electricity|power|heating))\b|атак|удар|вибух|обстріл|поранен|постраждал|заги[нб]|пошкодж|руйнува|зруйн|евакуац|бойові дії/u;
const location =
  /(?:^|[ ,:])(?:in|across|throughout|inside|on|against|over|hit|hits|struck|strike|strikes|attack|attacks|attacked|pounds?|pounded|rocks?|rocked|shells?|shelled|bombed|raids?|targets?|targeted|в|у|на|по|атакували|атакувала|атакував|обстріляли|обстріляла|обстріляв|вдарили|вдарила)(?: the)?(?: [a-z]+s)?(?: central| northern| southern| eastern| western| occupied| північній| південній)?(?: (?:[a-z]+ )?(?:city|province|governorate|state|town|region|capital) of| місті)?$/u;
const passive =
  /^(?:(?:was|is|has been|again) (?:hit|struck|attacked|rocked|shelled|bombed)\b|(?:hit|struck|attacked|rocked|shelled|bombed)(?: by\b| during\b| overnight\b|$|[,:.])|under (?:attack|fire)|під (?:удар|обстріл|атак)|зазна[вл]|атакували|обстріляли)/u;
const source =
  /^(?:independent|times|post|monitor|chronicle|news|tribune|journal|observer|herald|reports?|says?|claims?|officials?|mayor|governor|based|government|police say|authorities|accuses?|влада|повідомили)(?!\p{L})/u;
const qualifier =
  /^(?:regions?|provinces?|governorates?|states?|districts?|oblasts?|raions?|count(?:y|ies)|areas?)\b|^(?:район|област)/u;
const speaker =
  /(?:reporters?|authorities|officials?|government|ministers?|leaders?|correspondent|journalists?|interview|speaking|based|meeting|met|talks|summit|discussions?|rally|press conference|bureau|police|влада|журналісти) (?:in|в|у)$|(?:^| )(?:from|by|according to|з|із|від)$/u;
const joined =
  /^(?:[,/&]|,? *(?:and|or|as well as|і|й|та|або))(?: (?:in|on|у|в|на))?$/u;

function headline(text, hint) {
  if (
    typeof text !== 'string' ||
    !text ||
    text.length > 4000 ||
    typeof hint !== 'string'
  )
    return null;
  hint = hint.toUpperCase();
  if (hint && !Object.hasOwn(countries, hint)) return null;
  const clean = fold(
    text
      .replace(/<[^>]*>/gu, ' ')
      .replace(
        /\b(?:the )?(?:Kyiv Independent|Kyiv Post|Moscow Times|New York Times|Jerusalem Post|Yemen Monitor|Washington Post)\b/gi,
        ' ',
      ),
  );
  if (!event.test(clean)) return null;
  if (
    /\b(?:paris,? texas|london,? ontario|odessa,? texas|moscow,? idaho|berlin,? (?:new hampshire|maryland))\b/.test(
      clean,
    )
  )
    return null;
  const matches = [...clean.matchAll(names)];
  return { clean, hint, matches };
}

function uniquePlace(name, hint) {
  const options = labels.get(name) ?? [];
  const choices = hint ? options.filter((p) => p.code === hint) : options;
  return choices.length === 1 ? choices[0] : null;
}

/** A hint may disambiguate a name, never supply one. Only return a broad
 * map label when there is one explicit, unambiguous event location. */
export function resolveConflictPlace(text, hint = '') {
  const parsed = headline(text, hint);
  return parsed ? singlePlace(parsed) : null;
}

function singlePlace({ clean, matches, hint }) {
  let found = null,
    previous;
  for (const match of matches) {
    const start = match.index,
      end = start + match[0].length;
    // An incident in the headline does not locate it in a later sentence
    // about a response abroad, or in a reporter's dateline.
    const before = clean
      .slice(Math.max(0, start - 140), start)
      .split(/[.!?;]/u)
      .at(-1)
      .trim();
    const after = clean
      .slice(end, end + 140)
      .split(/[.!?;]/u)[0]
      .trim();
    if (!event.test(before) && !event.test(after)) continue;
    if (source.test(after) || speaker.test(before)) continue;
    // Do not turn a country, publisher, speaker or unlisted district into a city.
    const listed =
      previous && joined.test(clean.slice(previous.end, start).trim());
    const localHeadline =
      matches.length === 1 &&
      !before &&
      /^: (?:death|dead|injur|at least|[0-9]|civilian|shelling|attack|violence)/.test(
        after,
      );
    const explicit =
      localHeadline || location.test(before) || passive.test(after);
    // Handles both "in X and Y" and "X and Y were hit".
    if (listed && (found || explicit)) return null;
    previous = { end };
    if (!explicit) continue;
    // A coordinated second place may not be in this small gazetteer.
    if (
      /^(?:,? *(?:and|or|as well as|та|або|і|й|&) )(?!killed|wounded|injured|damaged|destroyed|displaced|forced|left)/u.test(
        after,
      )
    )
      return null;
    const choice = uniquePlace(match[0], hint);
    if (!choice || (found && found !== choice)) return null;
    if (choice.precision === 'city' && qualifier.test(after)) return null;
    found = choice;
  }
  return found ? { ...found } : null;
}

// A list must share one event. Keep alternatives, ambiguous mentions, and
// statements about different events out of the result, even with a hint.
const listJoin =
  /^(?:,|,? *(?:and|&|as well as|і|й|та))(?: (?:in|on|у|в|на|по))?(?: the)?$/u;
const incompleteList =
  /(?:^| )(?:and|or|as well as|і|й|та|або) (?:in|on|у|в|на|по)(?: the)?$/u;
const separateClause =
  /[.!?;]\s*\S|\b(?:while|meanwhile|whereas|but|elsewhere|instead|allegedly|possibly|could|may|might|will|threatens?|warn\w*|plans?|talks|discuss\w*|denies|denied|alerts?|threats?|risk|fears?)\b|натомість|тим часом|тоді як|можлив|загроз|запереч|тривог/u;
const civilianOutcome =
  /пошкод(?:жено|жені|женою|жених|или|жена)|зруйн(?:овано|овані|ували)|постраждал[аио]|поранен[оіа]|загину(?:ли|в|ла|ло)|евакуювали/u;
const afterList =
  /^(?:$|[.!]$|(?:overnight|today|yesterday|last night|on (?:mon|tues|wednes|thurs|fri|satur|sun)day)[.!]?$|, (?:local )?(?:officials|authorities|police|medics|residents) (?:say|said|report|reported)[.!]?$)/u;
const damage =
  /^,? *(?:(?:damage[sd]?|destroy(?:ed|s)?|damaging|destroying) (?:several |residential )?(?:homes?|houses?|buildings?)|(?:homes?|houses?|buildings?) (?:were )?(?:damaged|destroyed)|(?:kill(?:ed|s|ing)?|wound(?:ed|s|ing)?|injur(?:e[sd]?|ing)) (?:\d+|several|civilians?|people)|(?:\d+|[a-z]+) (?:people |civilians? )?(?:injured|wounded|killed|displaced|dead|hurt))\b/u;
const passiveList =
  /^(?:(?:were|have been) )?(?:hit|struck|attacked|damaged|shelled)(?: by\b| during\b| overnight\b|[.!]?$)/u;

/** Return only complete lists of named places. Never spread one report to
 * places merely mentioned elsewhere in its text. */
export function resolveConflictPlaces(text, hint = '') {
  const parsed = headline(text, hint);
  if (!parsed || !parsed.matches.length) return [];
  const { clean, matches } = parsed;
  if (matches.length > 1 && separateClause.test(clean)) return [];
  if (incompleteList.test(clean.slice(0, matches[0].index).trim())) return [];
  const end = (match) => match.index + match[0].length;
  let start = -1,
    last = -1;
  for (let i = 1; i < matches.length; i++) {
    const gap = clean.slice(end(matches[i - 1]), matches[i].index).trim();
    if (!listJoin.test(gap)) continue;
    if (start < 0) start = i - 1;
    else if (last !== i - 1) return [];
    last = i;
  }
  if (start < 0) {
    // A comma can introduce an unknown list member. Never return a partial
    // result just because the first name was recognized.
    for (const match of matches) {
      const tail = clean.slice(end(match)).trim();
      if (
        /^(?:,? *(?:and|or|і|й|та|або) |[,/&])/u.test(tail) &&
        !afterList.test(tail) &&
        !damage.test(tail) &&
        !/^, (?:\d+|injuring|killing|wounding|damaging|says?\b)/u.test(tail)
      )
        return [];
    }
    const place = singlePlace(parsed);
    return place ? [place] : [];
  }
  if (last - start >= 8) return [];
  const before = clean.slice(0, matches[start].index).trim();
  let after = clean.slice(end(matches[last])).trim();
  const sharedRegion = /^(?:regions|oblasts)\b/.test(after);
  if (sharedRegion) after = after.replace(/^(?:regions|oblasts)\b/, '').trim();
  if (source.test(after) || speaker.test(before) || qualifier.test(after))
    return [];
  const passiveImpact = !before && passiveList.test(after);
  if (!passiveImpact && !location.test(before)) return [];
  if (/[\u0400-\u04ff]/u.test(clean)) {
    if (
      !civilianOutcome.test(clean) ||
      !(
        afterList.test(after) ||
        /^,? *(?:після |внаслідок )?(?:обстріл\p{L}* |удар\p{L}* |атак\p{L}* )?(?:пошкод|зруйн|постраждал|поранен|загину|евакуювали)/u.test(
          after,
        )
      )
    )
      return [];
  } else if (
    !passiveImpact &&
    !damage.test(after) &&
    (!event.test(before) || !afterList.test(after))
  )
    return [];

  const list = matches.slice(start, last + 1);
  const places = list.map(([name]) =>
    uniquePlace(sharedRegion ? name + ' region' : name, parsed.hint),
  );
  if (places.some((p) => !p || p.code !== places[0].code)) return [];
  // A comma between a city and a province may simply qualify one place.
  const span = clean.slice(matches[start].index, end(matches[last]));
  if (
    places.some((p) => p.precision !== places[0].precision) &&
    !/(?:^| )(?:and|та|і|й|&|as well as) /u.test(span)
  )
    return [];
  // Additional names may be an attribution, but cannot be another location.
  if (matches.length !== list.length) {
    const context = [before, matches[start][0], after].join(' ');
    if (
      resolveConflictPlace(context, parsed.hint)?.place !==
      uniquePlace(matches[start][0], parsed.hint)?.place
    )
      return [];
  }
  return [...new Set(places)].map((place) => ({ ...place }));
}
