# Changelog

## 0.1.1

- Fixed startup cancellation, retry after shutdown timeout and ambiguous external process selection.
- Restored scrolling in small dialogs and tables.
- Restricted static file inspection and inherited environment variables. Replaced the machine-specific tool path with a selectable fallback folder.
- Added a SQLite worker and a migration for environment variable names.
- Reduced idle rendering, indexed process discovery and improved log delivery under load.
- Updated build dependencies, added lint and macOS CI, and expanded regression coverage.

## 0.1.0

Initial macOS release with project discovery, lifecycle controls, logs, ports and SQLite persistence.
