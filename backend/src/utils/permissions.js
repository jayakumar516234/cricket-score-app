const idOf = (v) => String(v?._id ?? v);
const owns = (user, doc) => !!doc?.createdBy && idOf(doc.createdBy) === idOf(user._id);

/** Super Admin and Admin manage all teams. Team Admins manage only the teams they created. */
export function canManageTeam(user, team) {
  if (!user) return false;
  return user.role === 'superadmin' || user.role === 'admin' || owns(user, team);
}

// Viewers can only look; Team Admins can create at most 1 team; Super Admin / Admin unlimited.
export const canCreateTeams = (user, ownedCount = 0) => {
  if (!user || user.role === 'viewer') return false;
  if (user.role === 'superadmin' || user.role === 'admin') return true;
  return ownedCount < 1;
};
export const canCreateMatches = (user) => !!user && user.role !== 'viewer';

export const isViewer = (user) => user?.role === 'viewer';
/** A viewer may only see their own team and the matches that team plays. */
export const viewerMayViewTeam = (user, teamId) => !isViewer(user) || String(user.viewTeam) === String(teamId?._id ?? teamId);
export const viewerMayViewMatch = (user, match) => !isViewer(user) || viewerMayViewTeam(user, match.homeTeam) || viewerMayViewTeam(user, match.awayTeam);

/** Match management & scoring permissions:
 *  - Super Admin & Admin can manage all matches.
 *  - Normal matches (!match.tournament): ONLY the match creator or owners/managers of Team 1 (homeTeam) or Team 2 (awayTeam) can edit/score.
 *  - Tournament matches (!!match.tournament): Team 1 and Team 2 do NOT have permission; ONLY the tournament organizer/creator (and official tournament scorers / admins) can edit/score. */
export function canManageMatch(user, match, homeTeamDoc = null, awayTeamDoc = null, tournamentDoc = null) {
  if (!user) return false;
  if (user.role === 'viewer') return false; // Explicit viewer role is read-only

  // Super Admin and Admin can manage all matches
  if (user.role === 'superadmin' || user.role === 'admin') return true;

  // Tournament match permission rule:
  // Team 1 and Team 2 owners do NOT have permission; only the tournament organizer (or official tournament scorer) can manage/score.
  if (match?.tournament) {
    if (user.role === 'scorer' && String(user.tournamentId) === String(match.tournament)) {
      return true;
    }
    const orgId = tournamentDoc?.organizer?._id ?? tournamentDoc?.organizer;
    if (orgId) {
      return idOf(orgId) === idOf(user._id);
    }
    return owns(user, match);
  }

  // Tournament scorer accounts are scoped to their tournament only
  if (user.role === 'scorer') return false;

  // Non-tournament (normal) match: creator, Team 1 (homeTeam) owner, or Team 2 (awayTeam) owner only
  if (owns(user, match)) return true;
  if (homeTeamDoc && canManageTeam(user, homeTeamDoc)) return true;
  if (awayTeamDoc && canManageTeam(user, awayTeamDoc)) return true;
  if (match?.homeTeam && typeof match.homeTeam === 'object' && owns(user, match.homeTeam)) return true;
  if (match?.awayTeam && typeof match.awayTeam === 'object' && owns(user, match.awayTeam)) return true;

  return false;
}
