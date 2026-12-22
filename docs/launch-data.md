# Launch data

Launches come from official lists (`src/lib/launchSources.js`) and OpenStreetMap. Official records win when both list the same place.

- Each record keeps its source, source ID, original name, access, fee, notes and download date. "Listed as public" means the source says so. Nobody has checked it for this app.
- `src/lib/launchCorrections.js` holds fixes keyed by source ID, with evidence and the date it was read, so they survive new downloads.
- An OpenStreetMap ramp with no access tag is "Unverified". Private, customer-only and permit sites are "Restricted".
- Sites that share a name stay separate. They merge only when they are within 0.15 miles in different lists, or 0.03 miles in the same list.
- A list that fails is named on screen. Lakes only offer directions to a launch listed on that lake.

## Known gaps

- 42 states have only the community map.
- Permit rules for Belle Isle's Venetian and Perkins ramps come from the state list. The city page lists the ramps but not the rules.
- Universal Lagoon and Med Pool are held out of the public list until someone confirms access.
- No launch has been checked in person.

## Before promoting in Florida or southern Texas

- [ ] Call or visit a sample of launches in each area, and record who checked and when
- [ ] Compare a day's forecast with conditions seen on the water
- [ ] Try the app outdoors on an iPhone and an Android phone
- [ ] Check that fees, permits and closures match the managing agency
- [ ] Note any launch locals use that the app lacks
