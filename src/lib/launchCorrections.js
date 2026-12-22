// Fixes to records from outside lists, applied after every import so they survive fresh downloads.
// Each one needs evidence. `checked` is when someone read that evidence, not when anyone visited.
//   hide: leave it out of the app    questionable: keep it out of the public list and explain why

export const CORRECTIONS = {
  'fl/OR10375RF': {
    name: 'Belle Isle Venetian Boat Ramp',
    why: 'The state list spells it "Venitian". The city spells it Venetian.',
    evidence: 'https://www.belleislefl.gov/node/2661',
    checked: '2026-12-22',
  },
  'fl/OR70039FP': {
    name: 'Lake Baldwin Park Boat Ramp',
    note: 'No gas engines.',
    why: 'The state list uses the older park name, Fleet Peoples Park.',
    evidence: 'https://cityofwinterpark.org/departments/parks-recreation/parks-playgrounds/parks/lake-baldwin-park/',
    checked: '2026-12-22',
  },
  'osm/way/1448534310': {
    hide: true,
    why: 'Inside private resort roads. It was labeled after Freshwater Oasis, a wading attraction at Discovery Cove, only because that pool was nearby.',
    evidence: 'https://discoverycove.com/orlando/experiences/freshwater-oasis/',
    checked: '2026-12-22',
  },
  'osm/node/2987356133': {
    questionable: 'Beside a theme park lagoon, with private service roads around it.',
    evidence: 'https://www.openstreetmap.org/node/2987356133',
    checked: '2026-12-22',
  },
  'osm/node/4465949793': {
    questionable: 'Inside a resort area, with private roads and paths around it.',
    evidence: 'https://www.openstreetmap.org/node/4465949793',
    checked: '2026-12-22',
  },
  'osm/node/3396257890': {
    questionable: 'Inside a marine park, next to its animal pools.',
    evidence: 'https://www.openstreetmap.org/node/3396257890',
    checked: '2026-12-22',
  },
}
