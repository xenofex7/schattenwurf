# Changelog

All notable changes to this project are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/)
and this project adheres to [Semantic Versioning](https://semver.org/).

## [Unreleased]

## [1.1.1] - 2026-12-15

### Added
- Year view with sun statistics for the whole year and a comparison between addresses
- The time slider now shows when the sun is behind the mountains and how long it stays above them
- Sunrise, first sun, mountain shade and nightfall are marked directly above the time slider
- New calendar and a "Today" button for picking the date
- Logo in the page header

### Changed
- The stats row shows sun hours instead of sunrise and sunset, and shade from buildings and trees now counts against them
- Cleaner look with square corners and thinner borders, and date and time controls each get their own row

### Fixed
- The measuring point no longer ends up at the wrong height when the page loads slowly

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

