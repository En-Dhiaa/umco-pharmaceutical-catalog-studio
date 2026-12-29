# UMCO Pharmaceutical Catalog Studio

Professional Multi-Page Pharmaceutical Catalog Designer & Print-Ready PDF Publishing System.

## Features

- **Exact A4 Reference Print Layout (`PharmaceuticalCatalogPage`)**
  - A4 portrait physical layout (`210mm × 297mm`) with configurable margins, rounded red outer border, and three-column structure (`Package` | `Details` | `Alternative`).
  - Visually continuous rounded **Package** column frame without horizontal dividers, synchronized row-by-row with **Details** and **Alternative** cells.
  - **Active Ingredients Editor** with independent structured items (`name`, `amount`, `unit`) and CSS Flexbox flexible leader lines (`dotted`, `dashed`, `solid`, `none`) that never collide.
  - **Unlimited Alternative Names Manager** with drag-and-drop reordering, search filtering, duplicate warnings, and adaptive density / overflow detection.
  - **Automatic Page Numbering** (`01`, `02`, `03`...) in the centered octagonal badge astride the red footer separator, with custom starting numbers, standard/two-digit formats, hiding, and per-page manual overrides.
  - **Custom Typography & Local Fonts**: Preloaded with `ITC Kabel Ultra BT`, `AbdoLine Bold`, `Thmanyah Serif Display Bold`, `Thmanyah Sans`, and `Cairo`, plus a Font Manager supporting custom `.woff`, `.woff2`, `.ttf`, and `.otf` uploads.
- **Full Desktop Publishing Studio**
  - Top toolbar with Save Status (`Saved`, `Saving...`, `Unsaved Changes`, `Save Failed`), Undo/Redo, Zoom (`Fit`, `100%`, `-`, `+`), Page Preview, Book Preview, Design Settings, Export PDF, and Export Images.
  - Collapsible Left Sidebar (`Pages`, `Products`, `Assets`, `Templates`) with `@dnd-kit` drag-and-drop page reordering and product dragging.
  - Context-aware Right Properties Inspector for Product Details, Ingredients, Alternatives, Package Images, Header, Column Headings, Footer, and Page Layout.
  - Responsive tablet & mobile workspace controls while keeping the rendered A4 print document strictly proportional.
- **SQLite Persistence & Portable Archives**
  - Persistent SQLite database (`node:sqlite`) + local filesystem asset & font storage + IndexedDB draft safety net.
  - Export and import complete `.umco-project.zip` archives containing project configuration, pages, products, images, logos, backgrounds, and referenced fonts.
- **Official PDF Alternatives Importer & Review Workflow**
  - Python PyMuPDF (`pymupdf`) table extraction + TypeScript matching engine (`server/scripts/extract_pdf_alternatives.py`, `pdfAlternativesService.ts`) that extracts brand names strictly from the official UMCO PDF coding sheet, splits multi-brand lists cleanly, prevents duplicate alternatives, blocks cross-form mismatches, and stores source traceability metadata in SQLite.
  - Interactive PDF Import Review comparison table (`Matched`, `New Alternative`, `Duplicate`, `Needs Review`, `Unmatched`) with manual relationship reassignment and a separate **Unmatched Alternatives** tab.
- **Advanced Product Filtering, Sorting & Page Organization**
  - Dynamic dosage-form filter pills (`Creams`, `Ointments`, `Gels`, `Oral Gels`, `Vaginal Creams`, `Sprays`, `Solutions / Liquids`, `Shampoos`), therapeutic specialty & subcategory filters, custom category creation, Arabic/English search, and 6 sort modes.
  - Non-destructive **Filtered View** vs **Complete Book View**, **Auto Organize Catalog** confirmation preview (4 products per full page), **Restore Original Import Order**, multi-placement page moves, and **Export Filtered Products**.
- **Playwright Chromium Print & 300 DPI Image Export**
  - Renders the exact `PharmaceuticalCatalogPage` component at `/print/:projectId`, waits for `document.fonts.ready` and all images, and exports vector A4 PDFs (with embedded fonts and selectable text) or 300 DPI (`2480 × 3508` px) PNG/JPG/ZIP exports.

## Requirements

- Node.js `>= 22.13` (tested on Node `v24.14.1` with built-in `node:sqlite`)
- Python 3 with `pymupdf` (for official PDF alternatives table extraction)
- **Google Chrome or Chromium** (Playwright uses managed Chromium or falls back to system Chrome / Edge)

## Windows Desktop Installer & Clean Release (`v1.2.0`)

Build both a Windows Installer (`dist-desktop/release/UMCO-Catalog-Studio-Setup-1.2.0.exe`) and a standalone Portable executable (`dist-desktop/release/UMCO-Catalog-Studio-1.2.0-Portable.exe`) containing the compiled studio app, bundled Node.js runtime, built-in fonts & templates, and a **clean empty starter database** (zero demo products on fresh install):

```bash
npm run desktop:icon
npm run desktop:dist
```

- **Clean First Install:** Launching a fresh installation creates a blank project ready to add products from scratch or import existing `.docx`/`.pdf`/`.zip` catalogs.
- **Safe Upgrades:** Existing user data, projects, products, uploaded assets, and fonts in `%APPDATA%\UMCO Catalog Studio\storage` are **never overwritten** when upgrading or uninstalling (`deleteAppDataOnUninstall: false`).
- **Backup & Diagnostics:** Use `File → Backup Database...`, `File → Open User Data Folder`, or `File → Open Logs Folder`.
- **Printing:** Press `Ctrl+P` anywhere in the Studio to open **Smart Print Studio** (supports A4, A3, Letter, Legal, Custom sizes, 150/300/600 DPI, vector PDF, PNG, JPG, margin overrides, and live preview). System Google Chrome or Microsoft Edge is automatically detected.
- *(Optional for local populated build only)* Run `npm run desktop:dist:local` to stage the local workspace `storage/umco-studio.db` snapshot.

## Installation & Setup

1. Copy environment configuration if needed:
   ```bash
   cp .env.example .env
   ```
2. Install dependencies:
   ```bash
   npm install
   ```
   *(On Windows PowerShell where `npm.ps1` execution policy is restricted, use `npm.cmd install`.)*
3. *(Optional if system Chrome is not installed)* Install Playwright Chromium:
   ```bash
   npx playwright install chromium
   ```

## Running the Application

### Development Mode (Frontend + Backend API)
```bash
npm run dev
```
- Studio UI: `http://localhost:5173`
- Backend REST API: `http://localhost:4000`

### Production Build & Start
```bash
npm run build
npm start
```
The Express server serves both `/api/*` and the built Vite client on `http://localhost:4000`.

## Running Tests

```bash
npm run typecheck
npm run build
npm test
```

Test suites in `tests/`:
- `tests/layout.test.ts`: A4 layout calculations, variable/equal row heights, overflow detection, automatic page numbering.
- `tests/backend.test.ts`: SQLite persistence, initial demo project (`MELA`, `GENTACIN`, `Neproct`, `ADAPALEN`), asset uploads, font loading, and ZIP project archive export/import validation.
- `tests/export.e2e.test.ts`: End-to-end Playwright Chromium PDF export, 300 DPI PNG/JPG export (`2480 × 3508` px), transparent PNG export, custom page ranges, and live Studio UI / Book Preview / Mobile viewport checks.
