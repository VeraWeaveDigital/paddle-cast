# QA matrix

IDs come from the December 2026 outside review. Tests are in `tests/unit` and `tests/e2e`.

| ID | What changed | Evidence |
| --- | --- | --- |
| S01, S05, S10, S12 | Cold and ice remove the score and stay in the headline. Partial history still warns. A cold month outlasts a mild week | `safety.test.js`, `decision.spec.js` |
| S02, S11 | Missing or impossible values stay missing, and block the score when essential | `safety.test.js`, `providers.test.js` |
| S03 | Gusts count progressively and block from 30 mph. "Calm" is not used when gusts dominate | `safety.test.js` |
| S04 | Storms block the hours either side. Fog gets worse smoothly and blocks when dense | `safety.test.js` |
| S06, S07 | Rivers, large lakes, Great Lakes and coast each add their own checks and say what wasn't checked | `safety.test.js`, `providers.test.js`, `places.spec.js` |
| S08, S13 | No expired advice in the evening. Winter never invites kayak fishing | `decision.spec.js` |
| S09 | Official alerts, including boating alerts beside a shoreline. A failed check says so | `safety.test.js`, `decision.spec.js`, `places.spec.js` |
| L01 to L03 | Attraction removed, questionable sites held back | `launches.test.js` |
| L04 to L06 | Resident permits, spelling, new park name with its old one kept | `launches.test.js` |
| L07 | Same-name sites told apart, never merged by name | `launches.test.js` |
| L08 to L10 | Sources, access levels, coordinates, map links | `launches.test.js`, `places.spec.js` |
| Q01 to Q03 | Best times hold the whole trip and the way back, with the peak inside | `windows.test.js`, `verdict.test.js` |
| Q04, Q06, Q08 | One fishing score, less moon weight, paddling first | `safety.test.js`, `decision.spec.js` |
| Q05 | Smooth pressure effect. Missing history is never "steady" | `windows.test.js` |
| Q07 | Stale and failed forecasts are labeled and can be retried | `decision.spec.js` |
| Q09, Q10 | Local time at the water, clock changes, midnight | `windows.test.js`, `decision.spec.js` |
| U01 to U05 | Answer first, larger text, no cut-off names or scores | `best.spec.js`, `access.spec.js` |
| U06 to U10 | Keyboard, focus, contrast, zip handling, 200% text | `access.spec.js`, `places.spec.js` |

Kept on purpose: the freezing pop-up's "Probably not worth it", now followed by "Avoid launching". Air that rounds to 32° counts as freezing, so the screen and the rule agree.

## Not tested

- Real phones, VoiceOver, TalkBack, or sunlight
- Real Overpass answers, which the test machine can't reach
- Offshore wind and wave period, which the app doesn't assess and says so for wind
- Whether scores match real trips or catches
