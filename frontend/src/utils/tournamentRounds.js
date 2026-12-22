export const TOURNAMENT_ROUND_OPTIONS = [
  'League Stage',
  'Group Stage',
  'Round 1',
  'Round 2',
  'Round 3',
  'Round 4',
  'Round 5',
  '1st League',
  '2nd League',
  '3rd League',
  '4th League',
  'Quarter-Final',
  'Semi-Final',
  'Final',
  'Qualifier 1',
  'Eliminator',
  'Qualifier 2',
  'Playoff',
];

export const TOURNAMENT_BYE_ROUND_OPTIONS = [
  { value: 'Round 1', label: 'Round 1 Bye (Advances to Round 2)' },
  { value: 'Round 2', label: 'Round 2 Bye (Advances to Round 3 / QF)' },
  { value: 'Round 3', label: 'Round 3 Bye' },
  { value: 'Round 4', label: 'Round 4 Bye' },
  { value: 'Round 5', label: 'Round 5 Bye' },
  { value: '1st League', label: '1st League Bye' },
  { value: '2nd League', label: '2nd League Bye' },
  { value: '3rd League', label: '3rd League Bye' },
  { value: '4th League', label: '4th League Bye' },
  { value: 'Quarter-Final', label: 'Quarter-Final Bye' },
  { value: 'Semi-Final', label: 'Semi-Final Bye' },
  { value: 'Final', label: '🏆 Final (Direct Finalist / Host Team)' },
];

export const TOURNAMENT_FORMAT_LIST = [
  {
    key: 'knockout',
    label: 'Knockout',
    badge: '🥊 Knockout',
    desc: 'One-by-one elimination & round progression',
  },
  {
    key: 'league',
    label: 'Points Table',
    badge: '📊 Points Table',
    desc: 'IPL-style Points, NRR & Top qualifiers',
  },
  {
    key: 'flexible',
    label: 'Open',
    badge: '🌐 Open',
    desc: 'Any team can play any team anytime',
  },
];

export function formatTournamentLabel(fmt) {
  const hit = TOURNAMENT_FORMAT_LIST.find((f) => f.key === fmt);
  return hit ? hit.label : fmt || 'Knockout';
}

export function resolveClientAllowedFormats(user, features, apiAllowed) {
  if (user && (user.role === 'superadmin' || user.role === 'admin')) {
    return ['knockout', 'league', 'flexible'];
  }
  if (Array.isArray(apiAllowed) && apiAllowed.length > 0) {
    return apiAllowed;
  }
  if (Array.isArray(user?.allowedTournamentFormats) && user.allowedTournamentFormats.length > 0) {
    return user.allowedTournamentFormats;
  }
  const map = features?.tournamentFormats;
  if (map && typeof map === 'object') {
    const active = TOURNAMENT_FORMAT_LIST.map((f) => f.key).filter((k) => Boolean(map[k]));
    if (active.length > 0) return active;
  }
  return ['knockout', 'league', 'flexible'];
}
