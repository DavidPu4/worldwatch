// ISO 3166-1 alpha-2. Keeping the list explicit excludes World Bank regional
// aggregates from a country selection and bounds the number of RSS requests.
const names = new Intl.DisplayNames('en', { type: 'region' });
export const countries = Object.freeze(
  Object.fromEntries(
    `AD AE AF AG AI AL AM AO AQ AR AS AT AU AW AX AZ BA BB BD BE BF BG BH BI BJ BL BM BN BO BQ BR BS BT BV BW BY BZ
    CA CC CD CF CG CH CI CK CL CM CN CO CR CU CV CW CX CY CZ DE DJ DK DM DO DZ EC EE EG EH ER ES ET FI FJ FK FM FO FR
    GA GB GD GE GF GG GH GI GL GM GN GP GQ GR GS GT GU GW GY HK HM HN HR HT HU ID IE IL IM IN IO IQ IR IS IT JE JM JO
    JP KE KG KH KI KM KN KP KR KW KY KZ LA LB LC LI LK LR LS LT LU LV LY MA MC MD ME MF MG MH MK ML MM MN MO MP MQ MR
    MS MT MU MV MW MX MY MZ NA NC NE NF NG NI NL NO NP NR NU NZ OM PA PE PF PG PH PK PL PM PN PR PS PT PW PY QA RE RO
    RS RU RW SA SB SC SD SE SG SH SI SJ SK SL SM SN SO SR SS ST SV SX SY SZ TC TD TF TG TH TJ TK TL TM TN TO TR TT TV
    TW TZ UA UG UM US UY UZ VA VC VE VG VI VN VU WF WS YE YT ZA ZM ZW`
      .split(/\s+/)
      .map((code) => [code, names.of(code)])
      .sort((a, b) => a[1].localeCompare(b[1], 'en')),
  ),
);

export const indicators = Object.freeze({
  growth: 'NY.GDP.MKTP.KD.ZG',
  trade: 'NE.TRD.GNFS.ZS',
  inflation: 'FP.CPI.TOTL.ZG',
});

export const evidencePath = '/api/predictive/evidence';

/** Read-only, country-level evidence. A missing observation is never a zero. */
export async function loadEvidence(code, { signal } = {}) {
  if (typeof code !== 'string' || !Object.hasOwn(countries, code))
    throw new RangeError('Choose a supported country.');

  try {
    const response = await fetch(`${evidencePath}?code=${code}`, {
      signal: signal
        ? AbortSignal.any([signal, AbortSignal.timeout(15_000)])
        : AbortSignal.timeout(15_000),
      redirect: 'error',
    });
    if (!response.ok) throw new Error('Evidence unavailable');
    const data = await response.json();
    if (
      data.code !== code ||
      !['growth', 'trade', 'inflation', 'headlines', 'errors'].every((key) =>
        Array.isArray(data[key]),
      )
    )
      throw new Error('Missing evidence');
    return data;
  } catch {
    signal?.throwIfAborted();
    return {
      country: countries[code],
      code,
      growth: [],
      trade: [],
      inflation: [],
      headlines: [],
      errors: ['Evidence service unavailable. Retry in a minute.'],
      fetchedAt: null,
    };
  }
}
