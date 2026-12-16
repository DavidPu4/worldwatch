// The existing parsers already check publisher hosts, publication times,
// topic, and location. Keep only brief, public headlines and coarse labels.
const exclude =
  /[<>\p{Cc}\p{Cf}°]|https?:|www\.|\b(?:military|drones?|missiles?|weapons?|troops?|munitions?|armed|soldiers?|artillery|front[ -]?lines?|deploy\w*|airfields?|coordinates?|checkpoints?|supply lines?|barracks|battalions?|submarines?|brigades?|radars?|rockets?|detonat\w*|ammunition|explosives?|bombs?|rifles?|tanks?|jets?|gun\w*|firing positions?|air defenses?|intercept\w*)\b/iu;

export function publicEvent(report, kind) {
  const { id, title, url, publisher, place, lat, lon, time, precision } =
    report;
  if (
    (!['city', 'region'].includes(precision) &&
      !(kind === 'news' && precision === 'country')) ||
    title.length > 180 ||
    title.split(/\s+/).length > 24 ||
    exclude.test(title) ||
    !url.startsWith('https://') ||
    !Number.isFinite(lat) ||
    !Number.isFinite(lon) ||
    Math.abs(lat) > 90 ||
    Math.abs(lon) > 180
  )
    return null;
  // Never spread a full report here. Summaries, citations and metadata
  // belong to the local client, not a redistributed data file.
  return {
    id,
    title,
    url,
    publisher,
    place,
    lat: Number(lat.toFixed(2)),
    lon: Number(lon.toFixed(2)),
    time,
    kind,
    precision,
  };
}
