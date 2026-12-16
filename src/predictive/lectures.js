// Public Videos and Live tabs at https://www.youtube.com/@PredictiveHistory
// (UC11aHtNnc5bEPLI4jf6mnYg), captured 2026-12-15. Dates are the watch pages'
// publication timestamps in UTC. Each video appears once, including reuploads.
import channel from './catalog/channel.json' with { type: 'json' };
import transcriptLinks from './catalog/transcriptLinks.json' with { type: 'json' };
import recent from './catalog/recent.json' with { type: 'json' };
import spring from './catalog/spring.json' with { type: 'json' };
import foundations from './catalog/foundations.json' with { type: 'json' };
import history from './catalog/history.json' with { type: 'json' };

const sources = channel.map((entry) => ({
  ...entry,
  evidenceUrl: transcriptLinks[entry.id],
}));
const byId = new Map(sources.map((video) => [video.id, video]));

// Each timestamp points into the original lecture. The linked transcript lets
// readers check the passage. Map locations illustrate the subject.
// Assessments are independent hypotheses to test against the background
// summaries, never quotations or retroactive forecasts.
function annotate(id, timestamp, segment, notes) {
  const video = byId.get(id);
  if (!video) throw new Error(`Missing Predictive History video ${id}`);
  const slug = id.toLowerCase().replaceAll('_', '-').replace(/^-+/, '');
  const anchor = String(segment).padStart(4, '0');
  return {
    ...video,
    timestamp,
    evidenceUrl: `https://jianglens.com/episodes/predictive-history-${slug}/transcript/#seg-${anchor}`,
    forecast: null,
    ...notes,
  };
}

export const lectures = [
  annotate('RE2UribEFIo', 430, 8, {
    region: 'Washington, DC, United States',
    lat: 38.9,
    lon: -77.04,
    code: 'US',
    theme: 'Reserve currencies',
    headline: 'Trade after dollar dominance',
    assessment:
      'Central banks can diversify long before exporters change how they bill customers. If reserves shift while invoices stay in dollars, the dollar could lose ground as a store of value and still dominate trade.',
    summary:
      'Could global trade continue without a single leading reserve currency? Central banks could spread reserves across several assets, though traders would face the extra cost of converting between currencies.',
    forecast:
      'If the dollar loses its leading role, the transition could take decades. The resulting mix would likely include dollars, other currencies and gold.',
    analogy:
      'Merchants can accept several forms of payment, though each extra exchange takes time.',
    question:
      'What sustained changes in central bank holdings would signal a shift after accounting for exchange rates?',
    actors: [
      { name: 'Central banks', goal: 'Keep assets they can use in a crisis.' },
      { name: 'Exporters', goal: 'Settle invoices at predictable cost.' },
    ],
  }),
  annotate('hE4l9WyLF3U', 2432, 34, {
    region: 'Seoul, South Korea',
    lat: 37.57,
    lon: 126.98,
    code: 'KR',
    theme: 'Demography',
    headline: 'The cost of competing for school places',
    assessment:
      'A subsidy for tutoring could push up the price of a scarce school place. Funding more places of comparable quality could change what families feel they must spend on each child.',
    summary:
      'Competition for status and scarce school places may encourage South Korean families to focus their resources on one child. Sustained low fertility would leave smaller generations entering the workforce.',
    forecast:
      'If these trends persist, South Korea could have far fewer workers per retiree by 2040. By 2100, more than half the population could be over 65.',
    analogy:
      'One family can gain an advantage by spending more on tutoring. When all families do it, the cost rises for everyone.',
    question:
      'How much could migration or later retirement offset a decline in workers per retiree?',
    actors: [
      {
        name: 'Parents',
        goal: 'Give their children better educational opportunities.',
      },
      {
        name: 'Policymakers',
        goal: 'Sustain care for a growing older population.',
      },
    ],
  }),
  annotate('x83HcLWvHI8', 3207, 45, {
    region: 'New Delhi, India',
    lat: 28.61,
    lon: 77.21,
    code: 'IN',
    theme: 'Trade and labor',
    headline: 'Could energy trade lead to labor migration?',
    assessment:
      'Recruitment becomes a lasting economic tie when employers invest in training and workers return for a second contract. Renewal rates would tell us more about that commitment than a surge in first-time hires.',
    summary:
      'Oil purchases have drawn India and Russia closer. Russian employers seeking workers could give the two countries a reason to expand cooperation beyond energy.',
    forecast:
      'The May 2026 forecast anticipates much closer India–Russia ties over the following 10 to 20 years as Russian employers recruit in India.',
    analogy:
      'The Gulf oil boom of the 1970s drew Indian workers into a growing regional labor market.',
    question:
      'Would work permits and multiyear hiring agreements rise even if oil purchases leveled off?',
    actors: [
      {
        name: 'Indian workers',
        goal: 'Find reliable jobs with better pay and protections.',
      },
      {
        name: 'Russian employers',
        goal: 'Fill persistent vacancies in industry.',
      },
    ],
  }),
  annotate('BIl5vJn6ohI', 190, 3, {
    region: 'Beijing, China',
    lat: 39.904,
    lon: 116.388,
    code: 'CN',
    theme: 'Economic diplomacy',
    headline: 'What a business delegation signals',
    assessment:
      'A large delegation is compatible with two very different deals. Companies can sign individual contracts in a day. A durable policy agreement would give both governments deadlines and a way to resolve disputes.',
    summary:
      'The number of business leaders accompanying Donald Trump to Beijing suggested that the US and China might be close to a broad economic agreement. Individual commercial deals could also explain the turnout.',
    forecast:
      'The May 14, 2026 forecast anticipated that the two governments would outline a broad agreement to stabilize the global economy by May 15.',
    analogy:
      'The 1972 Shanghai Communiqué set out areas for continued talks even as the two governments disagreed on major issues.',
    question:
      'What evidence from the May 2026 talks would distinguish a government agreement from a collection of company deals?',
    actors: [
      {
        name: 'US negotiators',
        goal: 'Secure better market access for American firms.',
      },
      {
        name: 'Chinese negotiators',
        goal: 'Reduce uncertainty for exporters and investors.',
      },
    ],
  }),
  annotate('E83dpuyvpiM', 455, 7, {
    region: 'Ottawa, Canada',
    lat: 45.42,
    lon: -75.7,
    code: 'CA',
    theme: 'National identity',
    headline: 'Where economic ties meet sovereignty',
    assessment:
      'A province can favor easier access to a neighboring market while insisting on control over taxes and public services. A referendum question that bundles those choices could hide the difference.',
    summary:
      'One hypothesis links Canada’s pursuit of economic growth to weaker social cohesion. The further claim that Canadians would support political union with the US rests on a contested assumption about a hypothetical referendum.',
    forecast:
      'A speculative scenario from August 2025 proposed that Canada could break apart and the United States could absorb it within 20 to 30 years.',
    analogy:
      'Canada’s 1988 election also raised the question of how closer economic ties with the United States might affect sovereignty.',
    question:
      'What polling evidence would separate support for closer trade from support for political union?',
    actors: [
      {
        name: 'Federal leaders',
        goal: 'Maintain national unity and public services.',
      },
      {
        name: 'Provincial governments',
        goal: 'Protect local authority and access to markets.',
      },
    ],
  }),
  annotate('exRK-85630k', 2343, 32, {
    region: 'Milwaukee, United States',
    lat: 43.04,
    lon: -87.91,
    code: 'US',
    theme: 'Electoral coalitions',
    headline: 'Two bets on the 2024 US ticket',
    assessment:
      'Voters decide the election, while a much smaller group shapes the ticket. Treating those decisions as separate bets reveals whether the analysis understood the electorate, the campaign, or both.',
    summary:
      'Doubts about the durability of Joe Biden’s 2020 coalition shaped the electoral outlook. Nikki Haley’s potential appeal to suburban voters made her a plausible running mate for Donald Trump.',
    forecast:
      'The May 2024 forecast favored Trump in the November presidential election. It tentatively picked Haley as the running mate and identified JD Vance as a serious alternative.',
    analogy:
      'The 1960 Kennedy–Johnson ticket paired candidates from Massachusetts and Texas, two very different political constituencies.',
    question:
      'How would the forecast score if the election result and the running mate choice were evaluated separately?',
    actors: [
      {
        name: 'Campaign strategists',
        goal: 'Reach undecided voters while retaining core supporters.',
      },
      {
        name: 'Convention delegates',
        goal: 'Agree on a ticket that can unite the party.',
      },
    ],
  }),
  annotate('CbamEcNuDXo', 1332, 20, {
    region: 'London, United Kingdom',
    lat: 51.51,
    lon: -0.09,
    code: 'GB',
    theme: 'Finance',
    headline: 'How courts draw capital across borders',
    assessment:
      'Investors reveal what they value when they choose where disputes will be heard. If firms choose English courts even when they hold assets elsewhere, legal predictability may have value of its own.',
    summary:
      'English property protections may have encouraged investors abroad to place wealth in Britain. Offshore financial services offer one explanation for the persistence of British influence after formal empire receded.',
    analogy:
      'A trading port can keep attracting business because merchants trust its courts.',
    question:
      'When two financial centers offer similar tax rates, do investors favor the one with more predictable courts?',
    actors: [
      { name: 'Investors', goal: 'Protect assets across borders.' },
      {
        name: 'Financial centers',
        goal: 'Attract business by offering dependable institutions.',
      },
    ],
  }),
  annotate('A2LMJerHcKM', 1650, 25, {
    region: 'Beijing, China',
    lat: 39.9,
    lon: 116.4,
    code: 'CN',
    theme: 'Education',
    headline: 'What imperial exams rewarded',
    assessment:
      'A narrow exam can make government records look more uniform than intellectual life really was. Comparing private writing with exam answers by the same scholars would help measure that gap.',
    summary:
      'Ming and Qing civil service exams gave aspiring officials a common curriculum. That shared training may have stabilized government while narrowing the range of subjects scholars pursued.',
    analogy:
      'A prestigious entrance test can shape what every school chooses to teach.',
    question:
      'Which fields of inquiry flourished among people outside the examination system?',
    actors: [
      {
        name: 'Imperial officials',
        goal: 'Recruit administrators who share a common training.',
      },
      {
        name: 'Scholars',
        goal: 'Earn a position and improve family standing.',
      },
    ],
  }),
  annotate('LWlTtdNww_k', 1190, 18, {
    region: 'Athens, Greece',
    lat: 37.98,
    lon: 23.73,
    code: 'GR',
    theme: 'Public memory',
    headline: 'The trial that shaped a philosopher’s legacy',
    assessment:
      'A juror worried about civic stability and a student defending free inquiry could agree on what Socrates said and disagree on the danger it posed. Their different audiences matter when weighing each account.',
    summary:
      'Athens tried Socrates soon after the end of oligarchic rule. One reading of Plato’s cave casts Socrates as a thinker punished for challenging beliefs that others took for granted.',
    analogy:
      'A courtroom verdict and a student’s memoir can leave very different portraits of the same person.',
    question:
      'How might an Athenian juror’s account of the trial differ from Plato’s portrait?',
    actors: [
      {
        name: 'Athenian jurors',
        goal: 'Defend civic norms after political upheaval.',
      },
      { name: 'Plato', goal: 'Preserve his teacher’s approach to inquiry.' },
    ],
  }),
  annotate('Dc54IquR7ik', 100, 2, {
    region: 'Rome, Italy',
    lat: 41.89,
    lon: 12.49,
    code: 'IT',
    theme: 'Succession',
    headline: 'What Octavian inherited from Caesar',
    assessment:
      'Caesar’s name gave his supporters a way to find one another after his death. If that helped Octavian win early backing, some allies should have committed before he could offer them money or office.',
    summary:
      'Caesar’s will made Octavian an adopted heir. After the assassination, that family tie may have helped Octavian turn public grief into support for a claim to power.',
    analogy:
      'An heir can inherit a family name immediately. Winning the confidence of the family’s allies takes longer.',
    question:
      'Which loyalties could Caesar’s name secure that a financial inheritance alone could not?',
    actors: [
      { name: 'Octavian', goal: 'Win the loyalty of Caesar’s supporters.' },
      {
        name: 'Republican senators',
        goal: 'Preserve the Senate’s authority over the succession.',
      },
    ],
  }),
  annotate('KSSSCznYrGo', 875, 12, {
    region: 'Giza, Egypt',
    lat: 29.98,
    lon: 31.13,
    code: 'EG',
    theme: 'Monuments',
    headline: 'What was the Great Pyramid built for?',
    assessment:
      'Organizing thousands of people could strengthen a ruler’s authority even if the sole purpose of the building was burial. Evidence of coordinated labor alone tells us little about a second purpose.',
    summary:
      'The mainstream interpretation identifies the Great Pyramid as a royal tomb. A speculative alternative proposes that the royal court sought to understand and harness divine power through its construction.',
    analogy:
      'A cathedral can express a ruler’s ambitions while bringing generations of craftspeople together.',
    question:
      'Which archaeological finds would support a purpose beyond royal burial?',
    actors: [
      {
        name: 'Royal court',
        goal: 'Give royal authority a lasting physical form.',
      },
      { name: 'Builders', goal: 'Coordinate skilled work on a vast project.' },
    ],
  }),
  annotate('e92jyBMmAyM', 510, 6, {
    region: 'Uruk, Iraq',
    lat: 31.32,
    lon: 45.64,
    code: 'IQ',
    theme: 'Rivers and myths',
    headline: 'Unpredictable rivers and the gods of Uruk',
    assessment:
      'Flood risk might shape stories in two ways. An exposed household could emphasize the whims of the gods, while a community that manages water together might emphasize shared obligations.',
    summary:
      'The Tigris and Euphrates flooded less predictably than the Nile. That contrast offers one way to read the struggle with uncertainty in the Epic of Gilgamesh.',
    analogy:
      'Two communities with different flood calendars may tell very different stories about the same rain.',
    question:
      'Do communities with similar flood patterns tell similar stories about divine power?',
    actors: [
      {
        name: 'Farmers',
        goal: 'Protect harvests against changing water levels.',
      },
      {
        name: 'Storytellers',
        goal: 'Give uncertainty and loss a shared meaning.',
      },
    ],
  }),
  annotate('JZ8P-FZHWnQ', 3740, 57, {
    region: 'Delft, Netherlands',
    lat: 52.01,
    lon: 4.36,
    code: 'NL',
    theme: 'Social class',
    headline: 'The price of respectability in Delft',
    assessment:
      'An expensive object could signal taste to a buyer even if few households owned one. A wide gap between painted rooms and household inventories would make aspiration a stronger explanation.',
    summary:
      'Commercial prosperity may have sharpened anxieties about wealth and respectability in the Dutch middle class. Vermeer’s domestic scenes offer clues to how households wanted others to see them.',
    analogy:
      'A carefully arranged family portrait can reveal what the household wants visitors to think.',
    question:
      'Which objects in Vermeer’s rooms also appear in household inventories from the period?',
    actors: [
      {
        name: 'Merchant households',
        goal: 'Display success without seeming extravagant.',
      },
      { name: 'Painters', goal: 'Find buyers for scenes of everyday life.' },
    ],
  }),
  annotate('enEET_0j_Y8', 3326, 56, {
    region: 'Paris, France',
    lat: 48.86,
    lon: 2.35,
    code: 'FR',
    theme: 'Political myth',
    headline: 'How Napoleon made personal rule appealing',
    assessment:
      'Support for order and personal loyalty are easiest to separate when a leader stumbles. Look for places where support for Napoleon’s institutions survived a decline in his personal popularity.',
    summary:
      'Napoleon cultivated a heroic public image. That reputation may have helped build support for personal rule in a country that had recently overthrown its monarchy.',
    analogy:
      'A founder’s story can overshadow the institutions and people that made an enterprise possible.',
    question:
      'How much support came from admiration for Napoleon, and how much from the desire for political stability?',
    actors: [
      {
        name: 'Napoleon',
        goal: 'Turn personal popularity into durable authority.',
      },
      {
        name: 'Republicans',
        goal: 'Protect institutions from a return to one-person rule.',
      },
    ],
  }),
  annotate('cvI8rukoda8', 974, 13, {
    region: 'Mohenjo-daro, Pakistan',
    lat: 27.33,
    lon: 68.14,
    code: 'PK',
    theme: 'Trade',
    headline: 'Shared weights across the Indus Valley',
    assessment:
      'Once enough trading partners accept a weight, each new merchant saves time by adopting it. This explanation predicts the closest agreement in weights along busy trade routes.',
    summary:
      'Common weights could help traders in distant cities agree on quantities. Long-distance exchange may have helped sustain Indus cities with planned streets and household sanitation.',
    analogy:
      'Standard shipping containers let companies move goods across borders without unpacking them at every port.',
    question:
      'How might merchants agree on a common measure without a central authority to enforce it?',
    actors: [
      {
        name: 'Traders',
        goal: 'Agree on quantities with unfamiliar partners.',
      },
      {
        name: 'Urban households',
        goal: 'Obtain reliable goods and shared services.',
      },
    ],
  }),
  annotate('QwfB-vXXKWU', 929, 12, {
    region: 'Hattusa, Türkiye',
    lat: 40.02,
    lon: 34.62,
    code: 'TR',
    theme: 'Elite competition',
    headline: 'Too many rivals for too few offices',
    assessment:
      'The timing of disputes matters. A rise in rival claims to office during prosperous years would suggest that political competition made the state fragile. A rise only after shortages would point to scarcity as the trigger.',
    summary:
      'Peter Turchin’s theory of elite overproduction offers one explanation for late Bronze Age instability. Fierce competition for a limited number of offices may have left societies less able to withstand several shocks at once.',
    analogy:
      'A growing pool of candidates can spend more effort competing for a few offices than maintaining the institution.',
    question:
      'Which records would show whether competition for office intensified before the crisis began?',
    actors: [
      {
        name: 'Officeholders',
        goal: 'Keep access to positions and privileges.',
      },
      {
        name: 'Challengers',
        goal: 'Find a route into positions of influence.',
      },
    ],
  }),
  annotate('1dwvgtc7XzY', 620, 8, {
    region: 'Aachen, Germany',
    lat: 50.78,
    lon: 6.08,
    code: 'DE',
    theme: 'Legitimacy',
    headline: 'Who could confer a Roman title?',
    assessment:
      'An endorsement gives the papacy lasting leverage only if future rulers need it too. The most revealing case would be a disputed succession in which one claimant could secure recognition and the other could not.',
    summary:
      'Charlemagne and later rulers claimed a Roman inheritance. Papal recognition may have helped justify imperial authority across the fragmented territories of Europe.',
    analogy:
      'An established institution can lend credibility to a new one by granting its charter.',
    question:
      'What leverage did the papacy gain by recognizing an emperor’s title?',
    actors: [
      {
        name: 'Frankish rulers',
        goal: 'Win recognition across different territories.',
      },
      {
        name: 'Papacy',
        goal: 'Preserve a role in recognizing imperial authority.',
      },
    ],
  }),
  annotate('mPQzAPnjYkM', 2293, 33, {
    region: 'Onon Valley, Mongolia',
    lat: 48.98,
    lon: 111.1,
    code: 'MN',
    theme: 'Coalitions',
    headline: 'How promotion could bridge rival clans',
    assessment:
      'Promotion across clan lines gives ambitious members a reason to support a wider coalition. Its durability depends on whether newcomers can keep advancing after the founder is gone.',
    summary:
      'Genghis Khan rewarded ability and loyalty across clan lines. Giving people a route to advancement beyond inherited rank may have helped unite competing groups.',
    analogy:
      'A merger changes loyalties when people from either organization can rise through the same promotion system.',
    question:
      'Which clan leaders stood to lose influence when promotion depended less on ancestry?',
    actors: [
      { name: 'Genghis Khan', goal: 'Build loyalties that cross clan lines.' },
      {
        name: 'Clan leaders',
        goal: 'Retain influence over their communities.',
      },
    ],
  }),
  annotate('VanPH0GFTsA', 924, 12, {
    region: 'Pirá Paraná basin, Colombia',
    lat: 0.09,
    lon: -70.42,
    code: 'CO',
    theme: 'Belief and place',
    headline: 'What a river story can preserve',
    assessment:
      'A place name can survive translation while the responsibilities attached to it disappear. Community accounts of who may visit a site and when could reveal what an outside map leaves out.',
    summary:
      'In Wade Davis’s account of the Barasana, stories about rivers, forests and ancestors help explain how a community understands its responsibilities to the landscape.',
    analogy:
      'A map records where a river flows. A story can also preserve why a site matters to a community.',
    question:
      'What obligations might community members describe differently from an outside researcher?',
    actors: [
      {
        name: 'Community elders',
        goal: 'Pass knowledge of the landscape to younger generations.',
      },
      {
        name: 'Researchers',
        goal: 'Interpret the relationship between ritual and place.',
      },
    ],
  }),
  annotate('-DnfGcvZrfA', 1712, 26, {
    region: 'Cusco, Peru',
    lat: -13.52,
    lon: -71.97,
    code: 'PE',
    theme: 'Sacred authority',
    headline: 'When sacred and political authority coincide',
    assessment:
      'If political authority depended on a single sacred office, losing its holder should have disrupted communities in similar ways. Different local responses would point to other sources of authority.',
    summary:
      'The loss of Inca rulers may have disrupted religious life and government at the same time. This interpretation gives sacred authority more weight than internal rivalries and disease in explaining the conquest.',
    analogy:
      'A succession crisis can affect several institutions at once when one person holds both religious and political authority.',
    question:
      'What does continued Indigenous resistance suggest about the limits of that explanation?',
    actors: [
      {
        name: 'Inca elites',
        goal: 'Preserve authority amid a contested succession.',
      },
      {
        name: 'Local communities',
        goal: 'Protect autonomy under changing rulers.',
      },
    ],
  }),
];

// Keep legacy citations and tracker IDs, but curate the Atlas separately.
// A historical analogy having coordinates doesn't make it a current event.
const notes = { ...history, ...foundations, ...spring, ...recent };
const detailed = new Map(lectures.map((item) => [item.id, item]));
const currentDiplomacy = new Set(['x83HcLWvHI8', 'BIl5vJn6ohI']);
export const catalog = sources.map((source) => ({
  ...source,
  ...(detailed.get(source.id) ?? notes[source.id]),
  mapped: Boolean(recent[source.id]?.region || currentDiplomacy.has(source.id)),
}));
export const mappedCases = catalog.filter((item) => item.mapped);
