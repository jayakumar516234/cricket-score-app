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

/** Delete permissions controlled by Super Admin feature flags (Super Admin & Admin can always delete). */
export function canDeleteTeam(user, team, features = {}) {
  if (!user || !team) return false;
  if (user.role === 'superadmin' || user.role === 'admin') return true;
  if (user.role === 'viewer' || user.role === 'scorer') return false;
  if (!canManageTeam(user, team)) return false;
  return Boolean(features?.allowUserDeleteTeams);
}

/** Live matches can only be deleted (by non-superadmin) during the 1st innings within 25% of the match, capped at 5 overs (30 legal balls). */
export function isWithinLiveMatchDeleteWindow(match, legalBallsBowled = 0) {
  if (!match || match.status !== 'live') return true;
  if ((match.currentInnings || 1) > 1) return false;
  const overs = Number(match.overs) || 0;
  if (overs <= 0) return false;
  // Total scheduled legal balls across both innings = overs * 2 * 6; 25% = overs * 3, max 5 overs (30 balls).
  const maxAllowedBalls = Math.min(Math.floor(overs * 3), 5 * 6);
  return (Number(legalBallsBowled) || 0) <= maxAllowedBalls;
}

export function canDeleteMatch(user, match, homeTeamDoc = null, awayTeamDoc = null, tournamentDoc = null, features = {}, legalBallsBowled = 0) {
  if (!user || !match) return false;
  if (user.role === 'superadmin') return true;
  if (user.role === 'admin') {
    if (match.status === 'completed') return false;
    if (match.status === 'live') return isWithinLiveMatchDeleteWindow(match, legalBallsBowled);
    return true;
  }
  if (user.role === 'viewer') return false;
  if (!canManageMatch(user, match, homeTeamDoc, awayTeamDoc, tournamentDoc)) return false;
  if (!features?.allowUserDeleteMatches) return false;
  if (match.status === 'live') return isWithinLiveMatchDeleteWindow(match, legalBallsBowled);
  return true;
}

export function canDeleteTournament(user, tournament, features = {}) {
  if (!user || !tournament) return false;
  if (user.role === 'superadmin' || user.role === 'admin') return true;
  if (user.role === 'viewer' || user.role === 'scorer') return false;
  const orgId = tournament?.organizer?._id ?? tournament?.organizer;
  if (!orgId || String(orgId) !== String(user._id)) return false;
  return Boolean(features?.allowUserDeleteTournaments);
}

/** Scope filter for GET /api/matches list visibility:
 *  - Super Admin / Admin: null (unrestricted)
 *  - Viewer: only matches played by viewTeam (excluding pending/declined)
 *  - Tournament Scorer: only matches in their assigned tournament
 *  - Regular Team User: only matches created by them, played by their teams, or in tournaments they organize */
export function buildMatchListScope(user, { myTeamIds = [], myTournamentIds = [] } = {}) {
  if (!user) return { _id: null };
  if (user.role === 'superadmin' || user.role === 'admin') return null;
  if (isViewer(user)) {
    return {
      $or: [{ homeTeam: user.viewTeam }, { awayTeam: user.viewTeam }],
      status: { $in: ['scheduled', 'live', 'completed', 'abandoned'] },
    };
  }
  if (user.role === 'scorer' && user.tournamentId) {
    return { tournament: user.tournamentId };
  }
  return {
    $or: [
      { createdBy: user._id },
      ...(myTeamIds.length ? [{ homeTeam: { $in: myTeamIds } }, { awayTeam: { $in: myTeamIds } }] : []),
      ...(myTournamentIds.length ? [{ tournament: { $in: myTournamentIds } }] : []),
    ],
  };
}
