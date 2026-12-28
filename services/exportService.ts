import type { CitizenScienceObservation, LogEntry, Route, TrackRecording } from '../types';

function triggerDownload(content: string, filename: string, mimeType: string) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.style.display = 'none';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

function csvEscape(val: unknown): string {
  const str = String(val ?? '');
  if (str.includes(',') || str.includes('"') || str.includes('\n')) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function xmlEscape(val: string): string {
  return val
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

const dateStamp = () => new Date().toISOString().split('T')[0];

export function exportObservationsCSV(observations: CitizenScienceObservation[]) {
  const headers = [
    'Timestamp',
    'Category',
    'Group',
    'Common Name / ID',
    'Scientific Name',
    'Count',
    'Behavior / Phenology',
    'Habitat',
    'Life Stage / Condition',
    'Notes',
    'Latitude (WGS84)',
    'Longitude (WGS84)',
    'Observer',
    'Vessel / Vehicle',
    'Captain / Driver',
    'Guide',
    'Mode',
    'Weather Snapshot',
    'Sync Status',
    'Photo URL',
  ];

  const rows = observations.map((o) =>
    [
      o.timestamp,
      o.category,
      o.faunaType,
      o.identification,
      o.scientificName ?? '',
      o.count ?? 1,
      o.action,
      o.habitat ?? '',
      o.lifeStageOrCondition ?? '',
      o.notes,
      o.lat !== null ? o.lat.toFixed(6) : '',
      o.lon !== null ? o.lon.toFixed(6) : '',
      o.observerName,
      o.boatName,
      o.captainName,
      o.guideName,
      o.operationMode ?? 'marine',
      o.weatherSnapshot ?? '',
      o.syncStatus,
      o.photoUrl,
    ]
      .map(csvEscape)
      .join(',')
  );

  triggerDownload(
    [headers.map(csvEscape).join(','), ...rows].join('\n'),
    `AuraNav_BCS_Observations_${dateStamp()}.csv`,
    'text/csv;charset=utf-8;'
  );
}

export function exportObservationsINaturalistCSV(observations: CitizenScienceObservation[]) {
  // iNaturalist bulk CSV import-compatible column layout
  const headers = [
    'Taxon name',
    'Date observed',
    'Description',
    'Place name',
    'Latitude / y coord / northing',
    'Longitude / x coord / easting',
    'Tags',
    'Geoprivacy',
  ];

  const rows = observations.map((o) => {
    const taxon = o.scientificName?.trim() || o.identification || o.faunaType;
    const descParts = [
      o.identification ? `Common ID: ${o.identification}` : '',
      o.count ? `Count: ${o.count}` : '',
      o.action ? `Behavior/Phenology: ${o.action}` : '',
      o.habitat ? `Habitat: ${o.habitat}` : '',
      o.lifeStageOrCondition ? `Stage/Condition: ${o.lifeStageOrCondition}` : '',
      o.notes,
      o.weatherSnapshot ? `Weather: ${o.weatherSnapshot}` : '',
      o.observerName ? `Observer: ${o.observerName}` : '',
      o.boatName ? `Vessel/Vehicle: ${o.boatName}` : '',
    ].filter(Boolean);

    const tags = ['AuraNav', 'BajaCaliforniaSur', o.category, o.faunaType]
      .filter(Boolean)
      .join(',');

    return [
      taxon,
      o.timestamp,
      descParts.join(' | '),
      'Baja California Sur, MX',
      o.lat !== null ? o.lat.toFixed(6) : '',
      o.lon !== null ? o.lon.toFixed(6) : '',
      tags,
      'open',
    ]
      .map(csvEscape)
      .join(',');
  });

  triggerDownload(
    [headers.map(csvEscape).join(','), ...rows].join('\n'),
    `AuraNav_BCS_iNaturalist_${dateStamp()}.csv`,
    'text/csv;charset=utf-8;'
  );
}

export function exportObservationsGeoJSON(observations: CitizenScienceObservation[]) {
  const features = observations
    .filter((o) => o.lat !== null && o.lon !== null)
    .map((o) => ({
      type: 'Feature',
      geometry: {
        type: 'Point',
        coordinates: [o.lon, o.lat],
      },
      properties: {
        id: o.id,
        timestamp: o.timestamp,
        category: o.category,
        group: o.faunaType,
        identification: o.identification,
        scientificName: o.scientificName ?? '',
        count: o.count ?? 1,
        actionOrPhenology: o.action,
        habitat: o.habitat ?? '',
        lifeStageOrCondition: o.lifeStageOrCondition ?? '',
        notes: o.notes,
        observerName: o.observerName,
        vesselOrVehicle: o.boatName,
        captainOrDriver: o.captainName,
        guideName: o.guideName,
        weatherSnapshot: o.weatherSnapshot ?? '',
        photoUrl: o.photoUrl,
        syncStatus: o.syncStatus,
      },
    }));

  const collection = {
    type: 'FeatureCollection',
    name: 'AuraNav Baja California Sur Citizen Science Sightings',
    features,
  };

  triggerDownload(
    JSON.stringify(collection, null, 2),
    `AuraNav_BCS_Sightings_${dateStamp()}.geojson`,
    'application/geo+json;charset=utf-8;'
  );
}

export function exportObservationsGPX(observations: CitizenScienceObservation[]) {
  const wpts = observations
    .filter((o) => o.lat !== null && o.lon !== null)
    .map(
      (o) => `  <wpt lat="${o.lat!.toFixed(6)}" lon="${o.lon!.toFixed(6)}">
    <time>${xmlEscape(o.timestamp)}</time>
    <name>${xmlEscape(o.identification || o.faunaType)}</name>
    <type>${xmlEscape(o.category)}</type>
    <desc>${xmlEscape(
      [o.scientificName, `Count: ${o.count ?? 1}`, o.action, o.habitat, o.notes].filter(Boolean).join(' | ')
    )}</desc>
  </wpt>`
    )
    .join('\n');

  const gpx = `<?xml version="1.0" encoding="UTF-8"?>
<gpx version="1.1" creator="AuraNav Baja Field Navigator" xmlns="http://www.topografix.com/GPX/1/1">
  <metadata>
    <name>AuraNav Baja California Sur Sightings</name>
    <time>${new Date().toISOString()}</time>
  </metadata>
${wpts}
</gpx>`;

  triggerDownload(gpx, `AuraNav_BCS_Sightings_${dateStamp()}.gpx`, 'application/gpx+xml;charset=utf-8;');
}

export function exportTrackGPX(track: TrackRecording) {
  const trkpts = track.points
    .map(
      (p) => `      <trkpt lat="${p.lat.toFixed(6)}" lon="${p.lon.toFixed(6)}">
        ${p.altitude != null ? `<ele>${p.altitude.toFixed(1)}</ele>` : ''}
        <time>${new Date(p.timestamp).toISOString()}</time>
      </trkpt>`
    )
    .join('\n');

  const gpx = `<?xml version="1.0" encoding="UTF-8"?>
<gpx version="1.1" creator="AuraNav Baja Field Navigator" xmlns="http://www.topografix.com/GPX/1/1">
  <trk>
    <name>${xmlEscape(track.name)}</name>
    <type>${xmlEscape(track.mode)}</type>
    <trkseg>
${trkpts}
    </trkseg>
  </trk>
</gpx>`;

  const safeName = track.name.replace(/[^a-zA-Z0-9_-]+/g, '_').slice(0, 32) || 'Track';
  triggerDownload(gpx, `AuraNav_${safeName}_${dateStamp()}.gpx`, 'application/gpx+xml;charset=utf-8;');
}

export function exportRouteGPX(route: Route) {
  const rtepts = route.waypoints
    .map(
      (wp) => `    <rtept lat="${wp.lat.toFixed(6)}" lon="${wp.lon.toFixed(6)}">
      <name>${xmlEscape(wp.name)}</name>
    </rtept>`
    )
    .join('\n');

  const gpx = `<?xml version="1.0" encoding="UTF-8"?>
<gpx version="1.1" creator="AuraNav Baja Field Navigator" xmlns="http://www.topografix.com/GPX/1/1">
  <rte>
    <name>${xmlEscape(route.name)}</name>
${rtepts}
  </rte>
</gpx>`;

  const safeName = route.name.replace(/[^a-zA-Z0-9_-]+/g, '_').slice(0, 32) || 'Route';
  triggerDownload(gpx, `AuraNav_Route_${safeName}_${dateStamp()}.gpx`, 'application/gpx+xml;charset=utf-8;');
}

export function exportNavLogCSV(navLog: LogEntry[]) {
  const headers = [
    'Timestamp (ISO)',
    'Mode',
    'Latitude',
    'Longitude',
    'Speed (kn)',
    'Speed (km/h)',
    'Course (°)',
    'Depth (m)',
    'Elevation (m)',
    'Wind (kn)',
    'Entry Type',
    'Notes',
  ];

  const rows = navLog.map((entry) =>
    [
      new Date(entry.timestamp).toISOString(),
      entry.mode ?? 'marine',
      entry.lat.toFixed(6),
      entry.lon.toFixed(6),
      entry.sog.toFixed(1),
      (entry.sog * 1.852).toFixed(1),
      entry.cog.toFixed(0),
      entry.depth.toFixed(1),
      entry.altitude != null ? entry.altitude.toFixed(1) : '',
      entry.windSpeed.toFixed(0),
      entry.manual ? 'Manual Note' : 'Auto Log',
      entry.note ?? '',
    ]
      .map(csvEscape)
      .join(',')
  );

  triggerDownload(
    [headers.map(csvEscape).join(','), ...rows].join('\n'),
    `AuraNav_Expedition_Log_${dateStamp()}.csv`,
    'text/csv;charset=utf-8;'
  );
}
