// Google Solar API coverage check at the site point (buildingInsights:findClosest), with the server's GOOGLE_MAPS_KEY (Solar API enabled on it).
// GET ?lat=&lon= → { on, covered, quality, imageryDate, roofSegments: [{ pitch, azimuth, area_m2 }], maxPanels, note }
// BASE quality and the expanded-coverage experiment are asked for, so the widest coverage is checked (satellite-based, 0.25 m/px).
export const runtime = 'nodejs';
export async function GET(req) {
  const key = process.env.GOOGLE_MAPS_KEY, u = new URL(req.url), lat = +u.searchParams.get('lat'), lon = +u.searchParams.get('lon');
  if (!key) return Response.json({ on: false, note: 'GOOGLE_MAPS_KEY مش مضبوط على السيرفر (Railway → Variables)، فما بقدر أفحص Google Solar API.' });
  if (!lat || !lon) return Response.json({ on: true, error: 'lat/lon ناقصة' }, { status: 400 });
  const q = (extra) => 'https://solar.googleapis.com/v1/buildingInsights:findClosest?location.latitude=' + lat + '&location.longitude=' + lon + '&requiredQuality=BASE' + extra + '&key=' + encodeURIComponent(key);
  try { let r = await fetch(q('&experiments=EXPANDED_COVERAGE')); if (r.status === 400) r = await fetch(q(''));
    const j = await r.json().catch(() => ({}));
    if (r.status === 404) return Response.json({ on: true, covered: false, note: 'Google Solar API ما بتغطي هالموقع (404).' });
    if (!r.ok) return Response.json({ on: true, covered: false, status: r.status, note: (j.error && j.error.message || 'خطأ ' + r.status).slice(0, 200) });
    const sp = j.solarPotential || {}, d = j.imageryDate || {};
    return Response.json({ on: true, covered: true, quality: j.imageryQuality, imageryDate: d.year ? d.year + '-' + String(d.month || 1).padStart(2, '0') + '-' + String(d.day || 1).padStart(2, '0') : '',
      center: j.center, maxPanels: sp.maxArrayPanelsCount || 0, roofArea_m2: sp.wholeRoofStats ? Math.round(sp.wholeRoofStats.areaMeters2) : 0,
      roofSegments: (sp.roofSegmentStats || []).slice(0, 20).map(s => ({ pitch: Math.round((s.pitchDegrees || 0) * 10) / 10, azimuth: Math.round(s.azimuthDegrees || 0), area_m2: Math.round((s.stats && s.stats.areaMeters2) || 0) })) });
  } catch (e) { return Response.json({ on: true, covered: false, note: String(e.message || e).slice(0, 200) }); } }
