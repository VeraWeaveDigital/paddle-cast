// Official public launch lists. OpenStreetMap is missing many launches, so these fill it in.
// All are keyless ArcGIS layers that allow browser requests. To cover another state, add an entry:
//   area:   [south, west, north, east] boxes where the list is worth asking
//   url:    the layer's address
//   fields: the columns `read` needs
//   read:   turns one record into { id, name, water, kind, carryIn, closed, restricted, fee, parking, acres },
//           or null to leave it out. `id` must be the list's own stable id so corrections keep matching.
//   page:   where a person can look the list up

import { readOfficial } from './launches.js'

const clean = (s) => String(s ?? '').replace(/\s+/g, ' ').trim()
const isYes = (v) => /^y/i.test(clean(v))

export const SOURCES = [
  {
    id: 'mn',
    name: 'Minnesota DNR',
    state: 'Minnesota',
    page: 'https://www.dnr.state.mn.us/water_access/index.html',
    area: [[43.3, -97.5, 49.6, -89.2]],
    url: 'https://enterprise.gisdata.mn.gov/aghost/rest/services/us_mn_state_dnr/struc_water_access_sites/FeatureServer/0',
    fields: 'unique_swas_id,objectid,access_name,launch_type,alerts,lake_name,water_body_acres,number_of_parking_lots',
    read: (p) => ({
      name: clean(p.access_name).replace(/ Public Water Access Site$/, ''),
      id: p.unique_swas_id ?? p.objectid,
      water: p.lake_name && `${clean(p.lake_name).replace(/ lake$/i, '')} Lake`,
      kind: p.lake_name ? 'lake' : null,
      acres: p.water_body_acres,
      carryIn: p.launch_type === 'Carry-In',
      closed: /clos|washed out/i.test(p.alerts || ''),
      parking: p.number_of_parking_lots,
    }),
  },
  {
    id: 'wi',
    name: 'Wisconsin DNR',
    state: 'Wisconsin',
    page: 'https://dnr.wisconsin.gov/topic/lands/BoatAccess',
    area: [[42.3, -93, 47.4, -86.6]],
    url: 'https://dnrmaps.wi.gov/arcgis2/rest/services/PR_Recreation/PR_Boat_Access_Shore_Fishing_WTM_Ext/MapServer/2',
    fields: 'BOATLANDING_SEQ_NO,LMS_BOAT_LANDING_NAME,WATERBODY_NAME_TEXT,LANDING_TYPE_CODE,ABANDON_FLAG',
    read: (p) =>
      p.ABANDON_FLAG === 'Yes' ? null : { id: p.BOATLANDING_SEQ_NO, name: p.LMS_BOAT_LANDING_NAME, water: p.WATERBODY_NAME_TEXT, carryIn: p.LANDING_TYPE_CODE === 'CARRY-IN' },
  },
  {
    id: 'mi',
    name: 'Michigan DNR',
    state: 'Michigan',
    page: 'https://www.michigan.gov/dnr/things-to-do/boating',
    area: [[41.6, -90.6, 48.4, -82.2]],
    url: 'https://services3.arcgis.com/Jdnp1TjADvSDxMAX/ArcGIS/rest/services/PRDBASPublicView/FeatureServer/0',
    fields: 'legacyid,globalid,name,waterbody,waterbodytype,nlanes,launch_status',
    read: (p) => ({
      id: p.legacyid ?? p.globalid,
      name: p.name,
      water: p.waterbody,
      kind: { 'Inland Lake': 'lake', 'Great Lake': 'great-lake', 'River/Stream': 'river' }[p.waterbodytype],
      carryIn: p.nlanes === 0,
      closed: p.launch_status === 'Closed',
    }),
  },
  {
    id: 'fl',
    name: 'Florida Fish and Wildlife',
    state: 'Florida',
    page: 'https://myfwc.com/boating/boat-ramps-access/',
    area: [[24.3, -87.8, 31.2, -79.8]],
    url: 'https://gis.myfwc.com/mapping/rest/services/Open_Data/FWC_Florida_Boat_Ramp_Inventory/MapServer/4',
    fields: 'RampID,RampName,RampType,AccessType,Status,isFeeRequired,WaterBodyName,WaterType,HydrologicalType',
    read: (p) => {
      if (/destroyed|permanently/i.test(p.Status)) return null
      return {
        id: p.RampID,
        name: p.RampName,
        water: p.WaterBodyName,
        kind: /salt/i.test(p.WaterType || '') ? 'coast' : /river|canal/i.test(p.HydrologicalType || '') ? 'river' : /lake/i.test(p.HydrologicalType || '') ? 'lake' : null,
        carryIn: p.RampType === 'Hand Launch Only',
        closed: /clos/i.test(p.Status),
        restricted: /restricted/i.test(p.AccessType),
        fee: isYes(p.isFeeRequired) ? true : /^no$/i.test(clean(p.isFeeRequired)) ? false : null,
      }
    },
  },
  {
    id: 'tx',
    name: 'Texas Parks and Wildlife',
    state: 'Texas',
    page: 'https://tpwd.texas.gov/fishboat/boat/',
    area: [[25.7, -106.8, 36.6, -93.4]],
    url: 'https://services1.arcgis.com/1mtXwieMId59thmg/ArcGIS/rest/services/BoatRamps_Public/FeatureServer/0',
    fields: 'TPWAID,AccessType,AccessTypeDescription',
    // Only the water is named, and "Colorado" alone reads oddly.
    read: (p) => {
      const water = clean(p.AccessTypeDescription)
      const bareRiver = p.AccessType === 'River/Stream' && water && !/river|creek|fork|bayou|stream|slough|branch|canal/i.test(water)
      const name = bareRiver ? `${water} River` : water
      return { id: p.TPWAID, name, water: name, kind: { 'River/Stream': 'river', 'Lake/Reservoir': 'lake', 'Bay/Beach': 'coast' }[p.AccessType] }
    },
  },
  {
    id: 'va',
    name: 'Virginia DWR',
    state: 'Virginia',
    page: 'https://dwr.virginia.gov/boating/',
    area: [[36.4, -83.8, 39.6, -75.1]],
    url: 'https://services.dwr.virginia.gov/arcgis/rest/services/Public/BoatingAccessSites/FeatureServer/0',
    fields: 'GlobalID,CLASS,SITENAME,WATERBODY,Type_of_Ramp,On_List',
    read: (p) =>
      p.On_List === 'N' ? null : { id: p.GlobalID, name: p.SITENAME, water: p.WATERBODY, kind: p.CLASS === 'SW' ? 'coast' : null, carryIn: /^(hand launch|canoe slide)/i.test(clean(p.Type_of_Ramp)) },
  },
  {
    id: 'wa',
    name: 'Washington DFW',
    state: 'Washington',
    page: 'https://wdfw.wa.gov/places-to-go/water-access-sites',
    area: [[45.4, -124.9, 49.1, -116.8]],
    url: 'https://geodataservices.wdfw.wa.gov/arcgis/rest/services/WP_RealEstate/WaterAccessSites/MapServer/0',
    fields: 'ManagedPlaceOID,ClosureType,ParkingLots,WaterAccessSiteName,BoatRamps,HandLaunches',
    // Some of these sites are shoreline fishing only.
    read: (p) => (p.BoatRamps || p.HandLaunches ? { id: p.ManagedPlaceOID, name: p.WaterAccessSiteName, carryIn: !p.BoatRamps, parking: p.ParkingLots, note: /seasonal/i.test(p.ClosureType || '') ? 'Closed for part of the year.' : null } : null),
  },
  {
    id: 'tn',
    name: 'Tennessee Wildlife Resources Agency',
    state: 'Tennessee',
    page: 'https://www.tn.gov/twra.html',
    area: [[34.9, -90.4, 36.8, -81.6]],
    url: 'https://tnmap.tn.gov/arcgis/rest/services/ENVIRONMENTAL/TWRA/MapServer/1',
    fields: 'Access_Num,Access_Are,Body_of_Wa,Ramp,Number_of,Landing_fo,Access_Fee,Comments',
    // The list mixes in bank fishing spots, and its yes/no columns use -1 for yes.
    read: (p) => {
      const ramp = p.Number_of > 0 || clean(p.Ramp) !== '' || /\bramp\b/i.test(p.Access_Are || '')
      if ((!ramp && p.Landing_fo !== -1) || /no public access/i.test(p.Comments || '')) return null
      return { id: p.Access_Num, name: p.Access_Are, water: p.Body_of_Wa, carryIn: !ramp, fee: p.Access_Fee === -1 ? true : null }
    },
  },
  {
    id: 'blm',
    name: 'Bureau of Land Management',
    page: 'https://www.blm.gov/visit',
    area: [[31.3, -124.7, 49.1, -102], [51, -170, 71.5, -129]],
    url: 'https://gis.blm.gov/arcgis/rest/services/recreation/BLM_Natl_Recs_pts/MapServer/1',
    fields: 'GlobalID,FET_NAME,FET_SUBTYPE,WEB_DISPLAY',
    read: (p) => (p.FET_SUBTYPE === 'Staging Area' || p.WEB_DISPLAY === 'NO' ? null : { id: p.GlobalID, name: p.FET_NAME }),
  },
]

/** The middle of a point or polygon, as [lon, lat]. */
function center(g) {
  if (g.type === 'Point') return g.coordinates
  const ring = g.type === 'MultiPolygon' ? g.coordinates[0][0] : g.coordinates[0]
  const mid = (k) => (Math.min(...ring.map((c) => c[k])) + Math.max(...ring.map((c) => c[k]))) / 2
  return [mid(0), mid(1)]
}

async function querySource(src, lat, lon, radiusM, getJSON) {
  const dLat = radiusM / 111000
  const dLon = dLat / Math.cos((lat * Math.PI) / 180)
  const params = new URLSearchParams({
    where: '1=1',
    geometry: [lon - dLon, lat - dLat, lon + dLon, lat + dLat].map((v) => v.toFixed(4)).join(','),
    geometryType: 'esriGeometryEnvelope',
    inSR: '4326',
    outSR: '4326',
    spatialRel: 'esriSpatialRelIntersects',
    outFields: src.fields,
    f: 'geojson',
  })
  const d = await getJSON(`${src.url}/query?${params}`)
  if (!Array.isArray(d.features)) throw new Error(src.id) // ArcGIS reports errors with HTTP 200
  const imported = Date.now()
  return d.features.flatMap(({ geometry, properties }) => {
    const r = geometry && src.read(properties)
    if (!r) return []
    const [x, y] = center(geometry)
    return readOfficial(src, r, y, x, imported) ?? []
  })
}

export const sourcesFor = (lat, lon) => SOURCES.filter((s) => s.area.some(([b, l, t, r]) => lat > b && lat < t && lon > l && lon < r))

/** Launches from every official list covering this spot, and which lists answered. */
export async function fetchOfficial(lat, lon, radiusM, getJSON) {
  const here = sourcesFor(lat, lon)
  const res = await Promise.allSettled(here.map((s) => querySource(s, lat, lon, radiusM, getJSON)))
  return {
    sites: res.flatMap((r) => r.value ?? []),
    sources: here.map((s, i) => ({ id: s.id, name: s.name, state: s.state ?? null, page: s.page, ok: res[i].status === 'fulfilled', count: res[i].value?.length ?? 0 })),
  }
}
