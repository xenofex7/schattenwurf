# Changelog

All notable changes to this project are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/)
and this project adheres to [Semantic Versioning](https://semver.org/).

## [Unreleased]

## [1.1.0] - 2026-12-15

### Added
- New year view with sun statistics for the whole year, including a comparison between two addresses
- The time slider now shows when the sun is behind the mountains and how long it stays above them
- Sunrise, first sun, mountain shade and nightfall times are pinned above the time slider
- A new calendar and a "Today" button make it quicker to pick a date

### Changed
- The stats row now shows sun hours instead of sunrise and sunset times
- Sun hours now subtract the shade from nearby buildings and trees
- Date and time controls now always sit on separate rows

### Fixed
- The measuring point no longer ends up at the wrong height when the map loads slowly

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

