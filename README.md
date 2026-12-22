# Paddle & Cast

Local kayaking and fishing conditions on your phone. Pick a spot by GPS or zip code and get:

- **Go, Caution or Avoid** right now, why, and how long until last light
- The best three nearby launches to consider, with directions
- **Paddle Score** and **Bite Score** for every hour, with the reasons behind them
- Wind, gusts, barometric pressure trend, air temperature, sky and rain chance
- Solunar feeding windows (major and minor), sunrise and sunset, moon phase
- A map of nearby lakes and boat launches with one-tap directions
- A private trip journal that stays on the device
- Opens on your current location when you allow it, with zip code or town search as the other way in

A VeraWeave product.

## Data sources

All free and keyless, called straight from the browser:

- [Open-Meteo](https://open-meteo.com/) forecast and geocoding (free for non-commercial use only, see below)
- [Zippopotam.us](https://zippopotam.us/) for US zip codes
- [OpenStreetMap](https://www.openstreetmap.org/copyright) via the Overpass API for lakes and launches
- [BigDataCloud](https://www.bigdatacloud.com/) client reverse geocoding for the place name
- OpenStreetMap standard tiles, recolored for the dark theme
- [suncalc](https://github.com/mourner/suncalc) for sun and moon math

- [National Weather Service](https://www.weather.gov/) alerts and waves, and [USGS](https://waterdata.usgs.gov/) water readings
- Official launch lists from state agencies and the Bureau of Land Management, listed in `src/lib/launchSources.js`

## Swapping the weather service

Scores and screens read one shape, documented in `src/lib/weather/index.js`. `VITE_WEATHER_PROVIDER` picks the service at build time:

- `open-meteo` (default): no key, non-commercial use only.
- `weatherapi`: [WeatherAPI.com](https://www.weatherapi.com/), free for commercial use with a credit link, which the footer then shows. Its key must stay secret, so it also needs `VITE_WEATHERAPI_PROXY`, the address of a small server that adds the key.

See `.env.example`.

## Develop

```sh
npm install
npm run dev
npm run build   # outputs dist/
npm test        # scoring, data and provider tests
npm run test:e2e # the app in a real browser, with recorded answers
```

See `docs/` for the scoring rules, launch data, outside services and QA matrix.

Built with Vite, React, Tailwind CSS and Leaflet.
