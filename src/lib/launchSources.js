// Official public launch lists. OpenStreetMap is missing many launches, so these fill it in.
// All are keyless ArcGIS layers that allow browser requests. To cover another state, add an entry:
//   area:   [south, west, north, east] boxes where the list is worth asking
//   url:    the layer's address
//   fields: the columns `read` needs
//   read:   turns one record into { name, water, carryIn, access }, or null to leave it out

const clean = (s) => String(s ?? '').replace(/\s+/g, ' ').trim()
const isYes = (v) => /^y/i.test(clean(v))

export const SOURCES = [
  {
    id: 'mn',
    area: [[43.3, -97.5, 49.6, -89.2]],
    url: 'https://enterprise.gisdata.mn.gov/aghost/rest/services/us_mn_state_dnr/struc_water_access_sites/FeatureServer/0',
    fields: 'access_name,launch_type,alerts',
    read: (p) => ({
      name: clean(p.access_name).replace(/ Public Water Access Site$/, ''),
      carryIn: p.launch_type === 'Carry-In',
      access: /clos|washed out/i.test(p.alerts || '') ? 'alert' : null,
    }),
  },
  {
    id: 'wi',
    area: [[42.3, -93, 47.4, -86.6]],
    url: 'https://dnrmaps.wi.gov/arcgis2/rest/services/PR_Recreation/PR_Boat_Access_Shore_Fishing_WTM_Ext/MapServer/2',
    fields: 'LMS_BOAT_LANDING_NAME,WATERBODY_NAME_TEXT,LANDING_TYPE_CODE,ABANDON_FLAG',
    read: (p) =>
      p.ABANDON_FLAG === 'Yes' ? null : { name: p.LMS_BOAT_LANDING_NAME, water: p.WATERBODY_NAME_TEXT, carryIn: p.LANDING_TYPE_CODE === 'CARRY-IN' },
  },
  {
    id: 'mi',
    area: [[41.6, -90.6, 48.4, -82.2]],
    url: 'https://services3.arcgis.com/Jdnp1TjADvSDxMAX/ArcGIS/rest/services/PRDBASPublicView/FeatureServer/0',
    fields: 'name,waterbody,nlanes,launch_status',
    read: (p) => ({ name: p.name, water: p.waterbody, carryIn: p.nlanes === 0, access: p.launch_status === 'Closed' ? 'alert' : null }),
  },
  {
    id: 'fl',
    area: [[24.3, -87.8, 31.2, -79.8]],
    url: 'https://gis.myfwc.com/mapping/rest/services/Open_Data/FWC_Florida_Boat_Ramp_Inventory/MapServer/4',
    fields: 'RampName,RampType,AccessType,Status,isFeeRequired,WaterBodyName',
    read: (p) => {
      if (/destroyed|permanently/i.test(p.Status) || /restricted/i.test(p.AccessType)) return null
      return {
        name: p.RampName,
        water: p.WaterBodyName,
        carryIn: p.RampType === 'Hand Launch Only',
        access: /clos/i.test(p.Status) ? 'alert' : isYes(p.isFeeRequired) ? 'fee' : null,
      }
    },
  },
  {
    id: 'tx',
    area: [[25.7, -106.8, 36.6, -93.4]],
    url: 'https://services1.arcgis.com/1mtXwieMId59thmg/ArcGIS/rest/services/BoatRamps_Public/FeatureServer/0',
    fields: 'AccessType,AccessTypeDescription',
    // Only the water is named, and "Colorado" alone reads oddly.
    read: (p) => {
      const water = clean(p.AccessTypeDescription)
      const bareRiver = p.AccessType === 'River/Stream' && water && !/river|creek|fork|bayou|stream|slough|branch|canal/i.test(water)
      return { name: bareRiver ? `${water} River` : water }
    },
  },
  {
    id: 'va',
    area: [[36.4, -83.8, 39.6, -75.1]],
    url: 'https://services.dwr.virginia.gov/arcgis/rest/services/Public/BoatingAccessSites/FeatureServer/0',
    fields: 'SITENAME,WATERBODY,Type_of_Ramp,On_List',
    read: (p) =>
      p.On_List === 'N' ? null : { name: p.SITENAME, water: p.WATERBODY, carryIn: /^(hand launch|canoe slide)/i.test(clean(p.Type_of_Ramp)) },
  },
  {
    id: 'wa',
    area: [[45.4, -124.9, 49.1, -116.8]],
    url: 'https://geodataservices.wdfw.wa.gov/arcgis/rest/services/WP_RealEstate/WaterAccessSites/MapServer/0',
    fields: 'WaterAccessSiteName,BoatRamps,HandLaunches',
    // Some of these sites are shoreline fishing only.
    read: (p) => (p.BoatRamps || p.HandLaunches ? { name: p.WaterAccessSiteName, carryIn: !p.BoatRamps } : null),
  },
  {
    id: 'tn',
    area: [[34.9, -90.4, 36.8, -81.6]],
    url: 'https://tnmap.tn.gov/arcgis/rest/services/ENVIRONMENTAL/TWRA/MapServer/1',
    fields: 'Access_Are,Body_of_Wa,Ramp,Number_of,Landing_fo,Access_Fee,Comments',
    // The list mixes in bank fishing spots, and its yes/no columns use -1 for yes.
    read: (p) => {
      const ramp = p.Number_of > 0 || clean(p.Ramp) !== '' || /\bramp\b/i.test(p.Access_Are || '')
      if ((!ramp && p.Landing_fo !== -1) || /no public access/i.test(p.Comments || '')) return null
      return { name: p.Access_Are, water: p.Body_of_Wa, carryIn: !ramp, access: p.Access_Fee === -1 ? 'fee' : null }
    },
  },
  {
    id: 'blm',
    area: [[31.3, -124.7, 49.1, -102], [51, -170, 71.5, -129]],
    url: 'https://gis.blm.gov/arcgis/rest/services/recreation/BLM_Natl_Recs_pts/MapServer/1',
    fields: 'FET_NAME,FET_SUBTYPE,WEB_DISPLAY',
    read: (p) => (p.FET_SUBTYPE === 'Staging Area' || p.WEB_DISPLAY === 'NO' ? null : { name: p.FET_NAME }),
  },
]

const GENERIC = /^(unnamed )?(public )?(boat )?(ramp|launch|landing|access)$/i
const SAYS_LAUNCH = /launch|ramp|landing|access|marina|put[- ]?in|take[- ]?out|dock|boat livery/i

function launchName(rawName, rawWater) {
  let name = clean(rawName)
  const water = clean(rawWater)
  if (!name || GENERIC.test(name)) name = water
  if (!name) return 'Public launch'
  if (name === name.toUpperCase()) name = name.toLowerCase().replace(/(^|[\s(/-])([a-z])/g, (_, a, b) => a + b.toUpperCase())
  return SAYS_LAUNCH.test(name) ? name : `${name} launch`
}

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
  return d.features.flatMap(({ geometry, properties }) => {
    const r = geometry && src.read(properties)
    if (!r) return []
    const [x, y] = center(geometry)
    const name = launchName(r.name, r.water)
    const water = clean(r.water)
    return [{
      src: src.id,
      lat: y,
      lon: x,
      name,
      near: water && !name.toLowerCase().includes(water.toLowerCase()) ? water : null,
      carryIn: !!r.carryIn,
      access: r.access ?? null,
    }]
  })
}

/** Launches from every official list covering this spot. `complete` is false if any list didn't answer. */
export async function fetchOfficial(lat, lon, radiusM, getJSON) {
  const here = SOURCES.filter((s) => s.area.some(([b, l, t, r]) => lat > b && lat < t && lon > l && lon < r))
  const res = await Promise.allSettled(here.map((s) => querySource(s, lat, lon, radiusM, getJSON)))
  return { sites: res.flatMap((r) => r.value ?? []), complete: res.every((r) => r.status === 'fulfilled') }
}
