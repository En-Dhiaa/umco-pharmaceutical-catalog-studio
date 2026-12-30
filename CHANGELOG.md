# Changelog — UMCO Pharmaceutical Catalog Studio

## [1.2.1] - 2026-12-30

### Bug Fixes
- Fixed Windows NSIS Installer & Portable packaging omitting `resources/backend/node_modules` (causing `ERR_MODULE_NOT_FOUND: Cannot find package 'express'` when launched from outside the source repository).
- Added `scripts/after-pack.mjs` `afterPack` hook with strict dependency verification before installer packaging.
- Preserved `%APPDATA%\umco-catalog-studio-desktop\storage` user data across upgrades.

## [1.2.0] - 2026-12-29

### Highlights
- **Clean Empty Initial Install (Start from Scratch)**:
  - First-time installation opens a completely clean blank project (`0` demo products, `1` blank Page 1) ready for building new pharmaceutical catalogs or importing files later.
  - Upgrading over any previous version automatically preserves `%APPDATA%\UMCO Catalog Studio\storage` (projects, products, uploaded images, fonts, templates) without data loss.
- **Streamlined Toolbar & Smart Dynamic Filtering**:
  - Replaced stacked multi-row filter pills with a single clean toolbar: **Smart Search**, **Filter** popover (auto-discovered dosage forms from SQLite, specialty/subcategory filters, custom field filters), **Sort** menu, **Apply Sorting**, **Auto Organize**, and compact actions menu.
- **Smart Catalog Organizer**:
  - Sort & reorganize across all book pages by Dosage Form, Therapeutic Category, Group/Subcategory, Alphabetical (A–Z / Z–A), Active Ingredient, Price, or any Custom Field.
  - Interactive **Before → After Preview** showing page counts, resulting groups, products moving between pages, locked-position preservation, overflow-safe A4 pagination, and full Undo/Redo (`Ctrl+Z` / `Ctrl+Y`).
- **Extensible Custom Fields & Columns**:
  - Add custom product fields (`Price`, `Wholesale Price`, `Manufacturer`, `Country of Origin`, `SKU`, `Pack Size`, `Notes`, or any custom column) with data types (`text`, `number`, `currency`, `select`, `boolean`, `date`, `textarea`), required/visibility flags, optional print rendering, and integration across Search, Filter, and Sorting.
- **Smart Print Studio (`Ctrl+P`) & Windows Shortcuts**:
  - Full `Ctrl+P` Print Studio with live scaled preview, Paper Sizes (`A4`, `A3`, `Letter`, `Legal`, `Custom`), `Portrait` / `Landscape`, Resolutions (`150`, `300`, `600`, or `Custom DPI`), margin/background overrides, font embedding, vector PDF, and output size estimate.
  - Standard Windows shortcuts: `Ctrl+S`, `Ctrl+Shift+S`, `Ctrl+P`, `Ctrl+O`, `Ctrl+N`, `Ctrl+Z`, `Ctrl+Y`, `Delete`, `Escape`.
- **Left-Aligned Application Menu Bar (`File | Edit | View | Help`)**:
  - Strict LTR menu bar pinned to the top-left so Windows Arabic OS locales never mirror menus to the right.
- **Windows Installer + Portable + Automated GitHub Releases**:
  - Added NSIS Installer (`UMCO-Catalog-Studio-Setup-1.2.0.exe`), Portable executable (`UMCO-Catalog-Studio-1.2.0-Portable.exe`), and automated GitHub Actions release workflow on tag push.

## [1.1.0] - 2026-12-12
- Packaged Electron desktop app with bundled Node runtime, toast notifications, synthesized Web Audio sounds, and responsive layout fixes.

## [1.0.0] - 2026-12-08
- Initial release with A4 pharmaceutical print engine, Product Overview Workspace, and PDF alternatives importer.
