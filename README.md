# Paddle & Cast

Local kayaking and fishing conditions on your phone. Pick a spot by GPS or zip code and get:

- **Paddle Score** and **Bite Score** for every hour, with the reasons behind them
- Wind, gusts, barometric pressure trend, air temperature, sky and rain chance
- Solunar feeding windows (major and minor), sunrise and sunset, moon phase
- A map of nearby lakes and boat launches with one-tap directions

A VeraWeave product.

## Data sources

All free and keyless, called straight from the browser:

- [Open-Meteo](https://open-meteo.com/) forecast and geocoding
- [Zippopotam.us](https://zippopotam.us/) for US zip codes
- [OpenStreetMap](https://www.openstreetmap.org/copyright) via the Overpass API for lakes and launches
- [BigDataCloud](https://www.bigdatacloud.com/) client reverse geocoding for the place name
- OpenStreetMap standard tiles, recolored for the dark theme
- [suncalc](https://github.com/mourner/suncalc) for sun and moon math

## Develop

```sh
npm install
npm run dev
npm run build   # outputs dist/
```

Built with Vite, React, Tailwind CSS and Leaflet.
