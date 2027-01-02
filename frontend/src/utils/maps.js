/**
 * Free (zero API key) Google Maps URL, embed preview URL, and WhatsApp sharing helpers.
 */

export function hasCoords(coords) {
  return Boolean(
    coords &&
      typeof coords.lat === 'number' &&
      typeof coords.lng === 'number' &&
      Number.isFinite(coords.lat) &&
      Number.isFinite(coords.lng)
  );
}

export function formatTeamPlaceLabel(team) {
  if (!team) return '';
  const parts = [team.groundName?.trim(), team.location?.trim()].filter(Boolean);
  return parts.join(', ');
}

export function hasTeamLocation(team) {
  if (!team) return false;
  return Boolean(team.location?.trim() || team.groundName?.trim() || hasCoords(team.locationCoords));
}

export function getGoogleMapsLink(team) {
  if (!hasTeamLocation(team)) return '';
  if (hasCoords(team.locationCoords)) {
    const { lat, lng } = team.locationCoords;
    return `https://www.google.com/maps/search/?api=1&query=${lat},${lng}`;
  }
  const query = formatTeamPlaceLabel(team);
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`;
}

export function getGoogleMapsEmbedUrl(team) {
  if (!hasTeamLocation(team)) return '';
  const q = hasCoords(team.locationCoords)
    ? `${team.locationCoords.lat},${team.locationCoords.lng}`
    : encodeURIComponent(formatTeamPlaceLabel(team));
  return `https://maps.google.com/maps?q=${q}&z=15&output=embed`;
}

export function shareTeamLocationWhatsApp(team) {
  if (!team || !hasTeamLocation(team)) return;
  const mapsUrl = getGoogleMapsLink(team);
  const ground = team.groundName?.trim();
  const loc = team.location?.trim();
  const lines = [`🏏 *${team.name}* — Ground Location`];
  if (ground) lines.push(`🏟️ Ground: ${ground}`);
  if (loc) lines.push(`📍 Area: ${loc}`);
  if (mapsUrl) lines.push(`🗺️ Google Maps:\n${mapsUrl}`);
  if (team.code) lines.push(`🔑 Team Code: *${team.code}*`);
  window.open(`https://api.whatsapp.com/send?text=${encodeURIComponent(lines.join('\n'))}`, '_blank');
}
