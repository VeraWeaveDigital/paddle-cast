# How scoring works

Every cutoff here is a cautious starting point, not an established safety limit. None has been checked against real trips. The app can't establish that a trip is safe.

## One hazard check

`src/lib/assess.js` lists what could go wrong in an hour. The top answer, both scores, the chart, best times, best places and screen-reader labels all read that list.

- **Block**: no score, never recommended.
- **Unknown**: something essential is missing, so no score.
- **Caution**: scored, with a cap.

| Condition | Result |
| --- | --- |
| Recent air averages 32°F or less | Block, ice and dangerous cold possible |
| Recent air averages 32 to 45°F | Block, dangerous cold water likely |
| Recent air averages 45 to 60°F | Caution, cap 45 rising to 79 |
| Air reads 32°F or less on screen | Block |
| USGS reading on the same water under 50°F | Block |
| Same, 50 to 60°F | Caution, cap 59 |
| Thunderstorm this hour, or the hour before or after | Block |
| Relevant National Weather Service warning, or an advisory for small boats | Block |
| Other relevant alert | Caution, cap 39 |
| Rip current, surf or beach alert | Block on the coast, ignored inland, cap 59 for a whole area |
| Alerts couldn't be checked | Caution, cap 79 |
| Gusts 30 mph or more, or wind 20 mph or more | Block |
| Gusts 25 to 30 mph | Caution, cap 39 |
| Gusts 18 mph or more and 12 mph above the wind | Caution, cap 59 |
| Visibility under 400 m, or a fog code with no visibility | Block |
| Visibility 400 to 1,000 m | Caution, cap 39 |
| Freezing rain | Block |
| Rain of 0.3 in an hour, or feels like 103°F | Caution, cap 39 |
| Sun more than 6° below the horizon | Block, too dark |
| Missing wind, gusts, temperature or sky; forecast over 6 hours old | Unknown |
| River | Caution, cap 79; cap 39 when flow rose 50% in a day |
| Great Lakes or coast waves 3 ft or more / 1.5 ft or more / unknown | Block / cap 39 / cap 59 |

Cold water is estimated from air because most lakes have no public readings. The past week counts, and for still water the past month counts too when it was colder. With under 24 hours of history the answer is unknown. A measurement can add a warning. It never removes one.

## Go, Caution, Avoid

- **Avoid**: the hour is blocked.
- **Caution**: any caution applies, the score is under 60, or the trip plus the spare time to get back won't fit before conditions turn or it gets dark.
- **Go**: none of those.

"Best places" judges each launch over its best window that day, using the area forecast plus that water's own type, readings, waves and alerts.

## Best times

A window must hold the whole trip and the spare time, with no missing, blocked or Poor hour. Trips are judged by their worst hour, then their average. Times start at the first number and end at the second.

## Paddle Score

Starts at 100. Wind, gusts, rain chance, fog and how the air feels subtract smoothly. The comfort setting scales wind only: Relaxed 1.25 (the default), Recreational 1, Experienced 0.85. It never changes a warning.

## Bite Score

An experimental estimate, not a chance of catching fish. With no Paddle Score there is no Bite Score. It starts at 42.

| Factor | Points |
| --- | --- |
| Near sunrise or sunset | up to +15 |
| Major / minor moon window | +12 / +7 |
| Cloud cover 65% or more | +5 |
| Wind 4 to 12 mph | +5 |
| Within 2.5 days of a new or full moon | +3 |
| Pressure change over 3 and 6 hours | -4 to +4 |
| Wind above 15 mph | -10 |

These are anglers' rules of thumb, kept as hypotheses. Pressure is small because its effect is unproven; [one yellow perch study](https://pines.bemidjistate.edu/j-earth-life-sci/50/) found none. At most it moves a score 4 points compared with leaving pressure out.

## Checking it against real trips

Private journals can't validate the model for us, because they never leave the device. A field study would need separate volunteers who agree to share, and should log canceled and turned-back trips and catch per hour. It should compare the scores with wind alone, time of day alone, and the model without pressure. Nobody should launch in unsafe conditions to collect data.
