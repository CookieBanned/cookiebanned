// CookieBanned settings you can edit.
self.CB_CONFIG = {
  // Paste your Chrome Web Store link here after you publish. Until then, shared
  // text and pictures simply leave the link out.
  SHARE_URL: '',
  // Your website, for the "About" link in the popup. Empty = no link.
  WEBSITE_URL: '',
  // Where "Report a miss" goes. Usually your GitHub repo address + '/issues'.
  // While it is empty, the button copies the report so people can paste it to you.
  ISSUES_URL: 'https://github.com/CookieBanned/cookiebanned/issues',
  // Show the "Pro" box in the popup. Set to false to hide it.
  PRO_TEASER: true,
  // Our rough guess at how much time one cookie banner costs you.
  SECONDS_PER_BANNER: 2,
  // Unsafe-site warnings: on for new installs. Change to false if you want them off until the user turns them on.
  SAFETY_DEFAULT_ON: true,
  // Public list of malware websites (URLhaus data, CC0, repackaged by the malware-filter project).
  // Downloaded once a day. If the first address is down, the next one is tried.
  MALWARE_FEEDS: [
    'https://malware-filter.gitlab.io/malware-filter/urlhaus-filter-hosts-online.txt',
    'https://curbengh.github.io/malware-filter/urlhaus-filter-hosts-online.txt',
    'https://malware-filter.pages.dev/urlhaus-filter-hosts-online.txt',
  ],
};

// What the paid version adds. The popup lists these when Pro is locked.
self.PRO_FEATURES = [
  { id: 'cam', name: 'Door Cam', blurb: 'Watch them get thrown out live, in a panel beside the page.' },
  { id: 'fp', name: 'Fingerprint Shield', blurb: 'Makes it hard for websites to recognise your device without cookies, and shows how often they try.' },
  { id: 'xray', name: 'Cookie X-ray', blurb: 'Every cookie already on your computer, with the tracking ones marked. One button throws those out.' },
  { id: 'reach', name: 'Tracker Reach', blurb: 'A map of which companies were on which of your websites.' },
  { id: 'identity', name: 'Identity toolkit', blurb: 'Leaked password check, password maker, and a different email name for every website.' },
  { id: 'links', name: 'Link Shield', blurb: 'Takes you straight to the page, without the tracking detour in between.' },
  { id: 'power', name: 'Power tools', blurb: 'Rules for one website, forget on close, hide anything, your own lists, breach alerts and your whole year on one picture.' },
];

// The doorman's career. A new rank for every so many banners and pop-ups he has handled for you.
self.CB_RANKS = [
  [0, 'Trainee'],
  [10, 'Doorman'],
  [50, 'Senior doorman'],
  [150, 'Head of the door'],
  [400, 'Head of security'],
  [1000, 'Legend of the door'],
];
self.rankFor = (n) => {
  let i = 0;
  while (i + 1 < self.CB_RANKS.length && n >= self.CB_RANKS[i + 1][0]) i++;
  const next = self.CB_RANKS[i + 1] || null;
  return { level: i, name: self.CB_RANKS[i][1], from: self.CB_RANKS[i][0], next: next && next[1], at: next && next[0] };
};
