import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { MapPin, Search, Crosshair, ExternalLink, Loader2, Trash2, Check } from 'lucide-react';
import { Modal } from './ui.jsx';
import { getGoogleMapsEmbedUrl, getGoogleMapsLink, hasCoords } from '../utils/maps.js';

/**
 * 100% Free Location & Ground Picker Modal (zero API keys required).
 * Supports searching towns/grounds via OpenStreetMap Nominatim, capturing current GPS coordinates,
 * and previewing the pin on a free embedded Google Map before saving to the team profile.
 */
export function LocationPickerModal({
  open,
  onClose,
  initialLocation = '',
  initialGroundName = '',
  initialCoords = null,
  onApply,
}) {
  const { t } = useTranslation();
  const [locationText, setLocationText] = useState(initialLocation);
  const [groundName, setGroundName] = useState(initialGroundName);
  const [coords, setCoords] = useState(hasCoords(initialCoords) ? initialCoords : null);
  const [searchQuery, setSearchQuery] = useState('');
  const [results, setResults] = useState([]);
  const [searching, setSearching] = useState(false);
  const [gpsBusy, setGpsBusy] = useState(false);
  const [err, setErr] = useState('');

  useEffect(() => {
    if (!open) return;
    setLocationText(initialLocation || '');
    setGroundName(initialGroundName || '');
    setCoords(hasCoords(initialCoords) ? initialCoords : null);
    setSearchQuery(initialGroundName || initialLocation || '');
    setResults([]);
    setErr('');
  }, [open, initialLocation, initialGroundName, initialCoords]);

  const handleSearch = async (e) => {
    e?.preventDefault?.();
    const q = searchQuery.trim();
    if (!q) return;
    setSearching(true);
    setErr('');
    try {
      const url = `https://nominatim.openstreetmap.org/search?format=json&addressdetails=1&limit=5&countrycodes=in&q=${encodeURIComponent(q)}`;
      const res = await fetch(url, { headers: { Accept: 'application/json' } });
      if (!res.ok) throw new Error('Map search unavailable right now');
      const data = await res.json();
      setResults(Array.isArray(data) ? data : []);
      if (!Array.isArray(data) || data.length === 0) {
        setLocationText(q);
        setCoords(null);
      }
    } catch {
      // Graceful fallback: keep manual text usable even if offline or Nominatim blocked
      setLocationText(q);
      setErr('Live map search unavailable. You can still type the town/ground name directly.');
    } finally {
      setSearching(false);
    }
  };

  const selectPlace = (item) => {
    const lat = Number(item.lat);
    const lng = Number(item.lon);
    const addr = item.address || {};
    const area =
      addr.village ||
      addr.town ||
      addr.city ||
      addr.suburb ||
      addr.county ||
      addr.state_district ||
      item.name ||
      searchQuery.trim();
    const nextLoc = String(area || '').slice(0, 80);
    setLocationText(nextLoc);
    if (!groundName.trim() && item.name && item.name !== area) {
      setGroundName(String(item.name).slice(0, 100));
    }
    if (Number.isFinite(lat) && Number.isFinite(lng)) {
      setCoords({ lat: Number(lat.toFixed(6)), lng: Number(lng.toFixed(6)) });
    }
    setResults([]);
    setErr('');
  };

  const handleUseGps = () => {
    if (!navigator?.geolocation) {
      setErr('GPS location is not supported on this browser.');
      return;
    }
    setGpsBusy(true);
    setErr('');
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const lat = Number(pos.coords.latitude.toFixed(6));
        const lng = Number(pos.coords.longitude.toFixed(6));
        setCoords({ lat, lng });
        try {
          const revUrl = `https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lng}`;
          const res = await fetch(revUrl, { headers: { Accept: 'application/json' } });
          if (res.ok) {
            const d = await res.json();
            const addr = d?.address || {};
            const area = addr.village || addr.town || addr.suburb || addr.city || addr.county || addr.state_district;
            if (area && !locationText.trim()) {
              setLocationText(String(area).slice(0, 80));
            }
          }
        } catch {}
        setGpsBusy(false);
      },
      () => {
        setErr('Unable to get GPS location. Please allow location access or search town name.');
        setGpsBusy(false);
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  const previewTeam = {
    location: locationText.trim(),
    groundName: groundName.trim(),
    locationCoords: coords,
  };
  const embedUrl = getGoogleMapsEmbedUrl(previewTeam);
  const directMapsUrl = getGoogleMapsLink(previewTeam);

  const handleClear = () => {
    setLocationText('');
    setGroundName('');
    setCoords(null);
    setResults([]);
    setErr('');
  };

  const handleSave = () => {
    onApply({
      location: locationText.trim().slice(0, 80),
      groundName: groundName.trim().slice(0, 100),
      locationCoords: coords,
    });
    onClose();
  };

  return (
    <Modal open={open} onClose={onClose} title={t('teams.pickMapTitle')} wide>
      <div className="space-y-3">
        <p className="text-[11px] sm:text-xs text-slate-500">
          {t('teams.pickMapHint')}
        </p>

        {/* Search + GPS row */}
        <div className="flex flex-col sm:flex-row gap-2">
          <div className="flex flex-1 gap-1.5">
            <div className="relative flex-1">
              <Search className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-slate-400" />
              <input
                type="text"
                className="input !pl-8 !py-1.5 text-xs sm:text-sm"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleSearch();
                  }
                }}
                placeholder="e.g. Chengalpattu, Salavakkam"
              />
            </div>
            <button
              type="button"
              onClick={handleSearch}
              disabled={searching || !searchQuery.trim()}
              className="btn btn-primary !py-1.5 !px-3 text-xs shrink-0"
            >
              {searching ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : t('common.search')}
            </button>
          </div>

          <button
            type="button"
            onClick={handleUseGps}
            disabled={gpsBusy}
            className="btn btn-outline !py-1.5 !px-3 text-xs font-bold border-emerald-300 text-emerald-800 hover:bg-emerald-50 shrink-0"
          >
            {gpsBusy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Crosshair className="h-3.5 w-3.5 text-emerald-600" />}
            <span>{t('teams.useCurrentGps')}</span>
          </button>
        </div>

        {err && <p className="text-[11px] font-medium text-amber-700 bg-amber-50 border border-amber-200 rounded-lg px-2.5 py-1.5">{err}</p>}

        {/* Search suggestions */}
        {results.length > 0 && (
          <ul className="max-h-40 overflow-y-auto rounded-xl border border-slate-200 divide-y divide-slate-100 bg-slate-50/70">
            {results.map((item) => (
              <li key={item.place_id}>
                <button
                  type="button"
                  onClick={() => selectPlace(item)}
                  className="w-full text-left px-3 py-2 hover:bg-emerald-50/80 transition flex items-start gap-2"
                >
                  <MapPin className="h-3.5 w-3.5 text-emerald-600 mt-0.5 shrink-0" />
                  <span className="text-xs text-slate-800 leading-snug">{item.display_name}</span>
                </button>
              </li>
            ))}
          </ul>
        )}

        {/* Editable Location & Ground Name (both optional) */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <div>
            <label className="label text-[11px]" htmlFor="mp-location">
              {t('teams.locationOptional')}
            </label>
            <input
              id="mp-location"
              type="text"
              maxLength={80}
              className="input !py-1.5 text-xs sm:text-sm"
              value={locationText}
              onChange={(e) => setLocationText(e.target.value)}
              placeholder="e.g. Chengalpattu / Salavakkam"
            />
          </div>
          <div>
            <label className="label text-[11px]" htmlFor="mp-ground">
              {t('teams.groundOptional')}
            </label>
            <input
              id="mp-ground"
              type="text"
              maxLength={100}
              className="input !py-1.5 text-xs sm:text-sm"
              value={groundName}
              onChange={(e) => setGroundName(e.target.value)}
              placeholder="e.g. Salavakkam Cricket Ground"
            />
          </div>
        </div>

        {/* Free Google Map Embed Preview */}
        {embedUrl ? (
          <div className="rounded-xl border border-slate-200 overflow-hidden bg-slate-100 space-y-0">
            <div className="flex items-center justify-between gap-2 bg-white px-3 py-1.5 border-b border-slate-200 text-[11px]">
              <div className="flex items-center gap-1.5 font-bold text-slate-700 truncate">
                <MapPin className="h-3.5 w-3.5 text-rose-600 shrink-0" />
                <span className="truncate">
                  {groundName.trim() || locationText.trim() || (coords ? `${coords.lat}, ${coords.lng}` : '')}
                </span>
                {coords && (
                  <span className="rounded-full bg-emerald-100 text-emerald-800 px-1.5 py-0.2 text-[9.5px] font-bold shrink-0">
                    GPS Pin
                  </span>
                )}
              </div>
              {directMapsUrl && (
                <a
                  href={directMapsUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 font-bold text-blue-600 hover:underline shrink-0"
                >
                  <span>{t('teams.openGoogleMaps')}</span>
                  <ExternalLink className="h-3 w-3" />
                </a>
              )}
            </div>
            <iframe
              title="Team Ground Map Preview"
              src={embedUrl}
              loading="lazy"
              referrerPolicy="no-referrer-when-downgrade"
              className="w-full h-48 sm:h-56 border-0 block"
            />
          </div>
        ) : (
          <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 p-5 text-center text-xs text-slate-500">
            {t('teams.mapPreviewEmpty')}
          </div>
        )}

        {/* Footer */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100">
          {(locationText || groundName || coords) ? (
            <button
              type="button"
              onClick={handleClear}
              className="btn btn-ghost text-xs text-red-600 hover:bg-red-50 !py-1.5 !px-2.5"
            >
              <Trash2 className="h-3.5 w-3.5" />
              <span>{t('teams.clearLocation')}</span>
            </button>
          ) : (
            <span />
          )}
          <div className="flex items-center gap-2">
            <button type="button" onClick={onClose} className="btn btn-outline text-xs !py-1.5 !px-3">
              {t('common.cancel')}
            </button>
            <button type="button" onClick={handleSave} className="btn btn-green text-xs !py-1.5 !px-3.5 font-bold">
              <Check className="h-3.5 w-3.5" />
              <span>{t('teams.applyLocation')}</span>
            </button>
          </div>
        </div>
      </div>
    </Modal>
  );
}
