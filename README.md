<img src="favicon.svg" alt="" width="72">

# Schattenwurf

**Sun or shade? Sun position, terrain horizon and building shadows for any point in Switzerland, in 3D.**

**[xenofex7.github.io/schattenwurf](https://xenofex7.github.io/schattenwurf/)**

Search an address or click anywhere on the map (garden, terrace, roof) and Schattenwurf tells you when that
spot gets direct sunlight on any day of the year: behind which mountain the sun disappears, when a neighbouring
building casts its shadow, and how many hours of sun are left in December.

It is a single static page: no backend, no build step, no tracking. All 3D data comes straight from the open
geodata services of [swisstopo](https://www.swisstopo.admin.ch).

## Features

- **Real 3D scene** (CesiumJS) with live shadows of buildings and trees: terrain (swissALTI3D), buildings (swissBUILDINGS3D),
  bridges and other structures (swissTLM3D), optional trees.
- **Terrain horizon up to 25 km.** For the chosen point the terrain is sampled in 180 directions, giving the
  skyline and the *effective* sunrise and sunset behind the mountains, independent of what the 3D view has loaded.
- **Sun path diagram** with the skyline, the selected day and the solstices, hour marks hidden behind the terrain
  shown in grey.
- **Day profile** in 10-minute steps: direct sun, shade from mountains, shade from buildings or trees.
- **Shade from buildings and trees** for every day of the year: the sky along the sun's path is scanned once per
  point, showing what blocks the sun and for how long.
- **Year view** with minimum, median, average and maximum sun per day and the total for each month (clear sky),
  side by side with a second address.
- **Sun path in the sky.** Look up in the 3D view (Shift + drag down) and the sun's course for the selected day is drawn as a line,
  with a dot marking the sun at the selected time.
- Favourite spots under a name of your choice, stored only in your browser.
- Elevation of the chosen point in metres above sea level.
- Date presets (today, equinoxes, solstices), calendar, time slider and day animation.
- Five looks to choose from: standard, modern, seventies, neon and old almanac.
- Shareable links: location, date, time and comparison are kept in the URL.
- Swiss address search (swisstopo SearchServer), Swiss local time (CET/CEST).

## How it works

| Part | Method |
| --- | --- |
| Sun position | NOAA Solar Calculator algorithm (Meeus), incl. atmospheric refraction; cross-checked against [SunCalc](https://github.com/mourner/suncalc) in the tests |
| Terrain shade | Horizon profile: 2° azimuth steps × geometrically spaced samples from 20 m to 25 km, tile level by distance, corrected for earth curvature and terrestrial refraction (k = 0.13) |
| Building and tree shade | Ray cast from the point (1.5 m above ground or roof) towards the sun against the loaded 3D tiles |

The observer sits 1.5 m above the clicked surface. If an address lies on a building, the point is placed on its
roof; click next to the building to measure the garden instead.

## Limitations

- **Switzerland only**: terrain, buildings and search use swisstopo data.
- **Approximation, not an official sun-exposure report** (Besonnungsnachweis). Results depend on the accuracy of
  the 3D models.
- Buildings and trees are only checked against the 3D tiles currently loaded in the view. Zoom in close to the
  point before calculating the day profile.
- Trees are modelled as simple shapes; real foliage lets light through and changes with the seasons.

## Run locally

Any static file server works, ES modules do not load from `file://`:

```sh
npx serve .
# or
python3 -m http.server
```

## Tests

The solar and horizon math is pure JavaScript without dependencies and has unit tests (Node 20+):

```sh
npm install
npm test
```

## Project layout

```
index.html          markup
favicon.svg         favicon and logo
css/style.css       standard look (light and dark)
css/themes.css      the other looks
src/sun.js          sun position, sunrise/sunset, Swiss time zone
src/horizon.js      terrain horizon profile and sun window
src/diagram.js      sun path diagram (SVG)
src/shade.js        shade of buildings and trees along the sun's path
src/tiles.js        splits large tile catalogues into parts loaded on demand, copes with lost downloads
src/calendar.js     date picker
src/favorites.js    favourite spots in the browser's local storage
src/popup.js        opening and closing of popups
src/search.js       address search
src/year.js         yearly statistics, table and chart
src/compass.js      tilting compass rose on the map
src/sky.js          sun path as a line in the sky
src/theme.js        look switcher
src/app.js          Cesium scene, UI, shadow checks
fonts/              Instrument Sans (self-hosted, OFL)
test/               node:test unit tests
```

GitHub Actions runs the tests and deploys the page to GitHub Pages on every push to `main`.

## Data and credits

- Geodata © [swisstopo](https://www.swisstopo.admin.ch): swissALTI3D, swissBUILDINGS3D, swissTLM3D, vegetation 3D,
  national maps, SWISSIMAGE. Free geodata, used with attribution according to swisstopo's terms of use.
- [CesiumJS](https://cesium.com/platform/cesiumjs/) (Apache 2.0), loaded from jsDelivr.
- [Instrument Sans](https://github.com/Instrument/instrument-sans) (SIL Open Font License 1.1).
- Archivo, Righteous, Outfit, Chakra Petch, Old Standard TT and UnifrakturCook (SIL Open Font License 1.1), loaded
  from jsDelivr by the looks that use them.
- Icons from [Lucide](https://lucide.dev) (ISC License), inlined as SVG.

## License

[MIT](LICENSE) © 2026 xenofex7
