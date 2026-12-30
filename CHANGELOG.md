# Changelog

All notable changes to this project are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/)
and this project adheres to [Semantic Versioning](https://semver.org/).

## [Unreleased]

## [1.3.1] - 2026-12-30

### Changed
- Sun hours are now marked as an upper bound when 3D data for the area is missing, since some shadows may not be accounted for

### Fixed
- Trees now disappear reliably when you switch them off while they are still loading
- The shade calculation no longer gets stuck when part of the map data fails to download
- The 3D view no longer flickers or reloads the page unexpectedly on iPhones

## [1.2.3] - 2026-12-20

### Added
- The sun now appears as a dot on its path across the sky, so its current position is easy to spot

## [1.2.1] - 2026-12-19

### Added
- The sun's path across the day is now drawn as a line in the sky of the 3D view
- The compass rose now shows the sun's path and its current position
- Favorite places can be saved and are remembered in your browser for your next visit
- The stats row now shows the elevation of the measuring point

### Changed
- Jumping back to today now also sets the clock to the current time

## [1.2.0] - 2026-12-15

### Added
- Year view with sun statistics for the whole year and a comparison between addresses
- The time slider now shows mountain shade, how long the sun stays above the mountains, and markers for sunrise, first sun, mountain shade and nightfall
- New calendar with a "Today" button for picking the date
- Compass rose that turns and tilts along with the 3D view
- Design menu with four additional looks

### Changed
- The stats row shows sun hours instead of sunrise and sunset, and shade from buildings and trees is now subtracted from them
- Refreshed interface with square corners, thinner borders, the logo in the header, and date and time controls on separate rows

### Fixed
- The measuring point now gets the correct height no matter how fast the map loads

## [1.0.2] - 2026-12-14

### Added
- 3D view of sun position, terrain horizon and building shadows for any spot in Switzerland
- Hovering the day profile bar shows the time and what is casting the shadow at that moment
- Date presets now include the 21st of every other month for quick seasonal comparisons
- The scene darkens at dusk and night, and dims while the sun is behind the mountains

### Changed
- The map now opens with aerial imagery and trees shown, and the share button has a clearer icon
- The selected date always shows as dd.mm.yyyy, whatever language your browser uses
- Mountains and hills no longer cast shadows in the 3D view, so building shadows are easier to read

### Fixed
- The measuring point no longer sits below the ground when the page first loads

