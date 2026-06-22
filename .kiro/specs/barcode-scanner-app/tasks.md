# Implementation Plan: Barcode Scanner App

## Overview

Build a client-side barcode scanner web application using plain HTML, CSS, and Vanilla JavaScript (no frameworks, no build tools). The app lets users scan barcodes or QR codes with their device camera, fill in item details, and maintain a persisted transaction list stored in `localStorage`. All code lives in one HTML file at the project root, one CSS file under `css/`, and one JS file under `js/`. A barcode decoding library (`@zxing/browser`) is loaded via a CDN `<script>` tag.

---

## Tasks

- [x] 1. Project scaffolding
  - Create `index.html` at the project root with:
    - HTML5 doctype, `<meta charset="UTF-8">`, `<meta name="viewport" content="width=device-width, initial-scale=1.0">`
    - `<link rel="stylesheet" href="css/styles.css">` in `<head>`
    - CDN `<script>` tag for `@zxing/browser` (jsDelivr UMD build) before closing `</body>`
    - `<script src="js/app.js">` after the ZXing script tag
    - Semantic structural elements: `<header>`, `<main>`, `<section id="scanner-section">`, `<form id="input-form">`, `<section id="list-section">`
  - Create `css/styles.css` as a placeholder file
  - Create `js/app.js` with a `DOMContentLoaded` listener wrapping all code in an IIFE
  - Verify the page opens from the local file system (`file://`) without console errors
  - _Requirements: 7.2, 8.1, 8.2_

- [x] 2. Input Form HTML markup
  - Inside `<form id="input-form">`, add:
    - `<label for="barcode-input">Barcode Code</label>`, `<input type="text" id="barcode-input" name="barcodeCode">`, `<span class="field-error" id="barcode-error"></span>`
    - `<label for="item-name-input">Item Name</label>`, `<input type="text" id="item-name-input" name="itemName">`, `<span class="field-error" id="item-name-error"></span>`
    - `<label for="category-select">Category</label>`, `<select id="category-select" name="category">` with a blank default option and options: Food, Transport, Fun; `<span class="field-error" id="category-error"></span>`
    - `<button type="button" id="scan-btn">Scan</button>`
    - `<button type="submit" id="save-btn">Save</button>`
  - Add `<video id="scanner-video" autoplay muted playsinline hidden></video>` and `<p id="scanner-message" hidden></p>` inside `<section id="scanner-section">`
  - Add `<p id="storage-error" hidden></p>` and `<ul id="transaction-list"></ul>` inside `<section id="list-section">`
  - _Requirements: 2.1, 2.2, 2.3, 1.4, 1.5, 1.6, 4.4_

- [ ] 3. Form validation — `Validator` module
  - [x] 3.1 Implement `Validator.validate(formData)` in `js/app.js`
    - Clear all three `<span class="field-error">` elements at the start of each call
    - Check `formData.barcodeCode.trim() !== ""`: if empty, set `#barcode-error` text and mark invalid
    - Check `formData.itemName.trim() !== ""`: if empty, set `#item-name-error` text and mark invalid
    - Check `formData.category` is one of `"Food"`, `"Transport"`, `"Fun"`: if not, set `#category-error` text and mark invalid
    - Return `true` only if all three checks pass; return `false` otherwise
    - _Requirements: 3.1, 3.2, 3.3, 3.4, 3.5_

  - [ ]* 3.2 Write property-based and unit tests for `Validator.validate()`
    - **Property 3** (fast-check, 100 iterations): Generate arbitrary `{barcodeCode, itemName, category}` combinations; assert `validate()` returns `true` iff all fields pass their constraints, and that error spans are set for exactly the invalid fields
    - Tag: `// Feature: barcode-scanner-app, Property 3: Validator correctness across all field combinations`
    - Unit test: all fields valid → `true`, no error spans populated
    - Unit test: all fields empty → `false`, all three error spans populated
    - _Requirements: 3.1–3.5_

- [ ] 4. localStorage persistence — `StorageService` module
  - [x] 4.1 Implement `StorageService` in `js/app.js`
    - `StorageService.loadTransactions()`: wrap `localStorage.getItem("barcodeTransactions")` + `JSON.parse` in `try/catch`; return `[]` on any error (missing key, corrupt JSON, SecurityError)
    - `StorageService.saveTransactions(txArray)`: wrap `JSON.stringify(txArray)` + `localStorage.setItem("barcodeTransactions", ...)` in `try/catch`; on failure call `UI.showStorageError()` and disable `#save-btn`
    - _Requirements: 4.1, 4.2, 4.4_

  - [ ]* 4.2 Write property-based and unit tests for `StorageService`
    - **Property 2** (fast-check, 100 iterations): Generate arbitrary transaction objects using `fc.record({barcodeCode: fc.string(), itemName: fc.string(), category: fc.constantFrom("Food","Transport","Fun"), timestamp: fc.integer()})`. Assert `saveTransactions([t])` then `loadTransactions()` returns array with identical transaction.
    - Tag: `// Feature: barcode-scanner-app, Property 2: Transaction storage round-trip`
    - Unit test: `loadTransactions()` returns `[]` when localStorage is empty
    - Unit test: `loadTransactions()` returns `[]` when stored value is corrupt JSON
    - Unit test: localStorage unavailable (mock throws SecurityError) → storage error banner shown, save button disabled
    - _Requirements: 4.1, 4.2, 4.4_

- [ ] 5. Checkpoint — all tests pass
  - Run all tests written so far; confirm they all pass before continuing
  - Resolve any failures before moving to the next phase

- [ ] 6. Transaction List rendering — `UI.renderTransactionList()`
  - [x] 6.1 Implement `UI.renderTransactionList(transactions)` in `js/app.js`
    - Clear the `<ul id="transaction-list">` before each render
    - If `transactions.length === 0`, insert `<li class="empty-state">No items yet. Scan or enter a barcode to get started.</li>` and return
    - Otherwise, reverse a copy of the array (newest-first) and for each transaction insert a `<li>` containing:
      - Barcode code text (e.g. in a `<span class="tx-barcode">`)
      - Item name text (e.g. in a `<span class="tx-name">`)
      - Category badge (e.g. in a `<span class="tx-category">`)
      - `<button class="delete-btn" data-index="N">Delete</button>` where `N` is the index in the **original** (un-reversed) stored array
    - _Requirements: 5.1, 5.2, 5.4, 6.1_

  - [x] 6.2 Add scrollable container styling in `css/styles.css`
    - Set `#list-section` or `#transaction-list` to `overflow-y: auto` with a `max-height` (e.g. `60vh`) so the list scrolls when it overflows
    - _Requirements: 5.3_

  - [ ]* 6.3 Write property-based and unit tests for `UI.renderTransactionList()`
    - **Property 5** (fast-check, 100 iterations): Generate arbitrary transaction arrays; assert each rendered `<li>` contains the transaction's `barcodeCode`, `itemName`, and `category` as visible text and has a `.delete-btn` with a `data-index` attribute
    - Tag: `// Feature: barcode-scanner-app, Property 5: Rendered list item completeness`
    - **Property 7** (fast-check, 100 iterations): Generate transaction arrays with distinct timestamps; assert the first rendered `<li>` corresponds to the transaction with the highest timestamp
    - Tag: `// Feature: barcode-scanner-app, Property 7: Transaction list renders newest-first`
    - Unit test: empty array → `<li class="empty-state">` with the correct message is the only list item
    - _Requirements: 5.1–5.4, 6.1_

- [ ] 7. Save Transaction flow
  - [x] 7.1 Wire the form Submit button in `js/app.js`
    - On `submit` event: call `event.preventDefault()`
    - Read trimmed values from `#barcode-input`, `#item-name-input`, and `#category-select` into a `formData` object
    - Call `Validator.validate(formData)`; if it returns `false`, stop
    - Build `{ barcodeCode, itemName, category, timestamp: Date.now() }`
    - Load existing array via `StorageService.loadTransactions()`, push new transaction, call `StorageService.saveTransactions()`
    - Call `UI.renderTransactionList(StorageService.loadTransactions())`
    - Clear `#barcode-input`, `#item-name-input`, reset `#category-select` to its blank default option
    - _Requirements: 2.4, 2.6, 3.5, 4.1_

  - [ ]* 7.2 Write property-based and unit tests for the Save flow
    - **Property 8** (fast-check, 100 iterations): Generate valid `{barcodeCode, itemName, category}` combinations (all non-empty, category from valid set). Simulate form submit; assert transaction is appended to localStorage and `renderTransactionList` is called.
    - Tag: `// Feature: barcode-scanner-app, Property 8: Submit with all-valid inputs triggers save`
    - **Property 6** (fast-check, 100 iterations): After any successful save, assert `#barcode-input.value === ""`, `#item-name-input.value === ""`, and `#category-select.value` is the blank option
    - Tag: `// Feature: barcode-scanner-app, Property 6: Form clears after every successful save`
    - Unit test: invalid form (one empty field) → no transaction added to localStorage
    - _Requirements: 2.4, 2.6, 3.5, 4.1_

- [ ] 8. Delete Transaction flow
  - [x] 8.1 Wire Delete button clicks using event delegation in `js/app.js`
    - Attach a single `click` listener on `<ul id="transaction-list">`
    - On click, check `event.target.matches(".delete-btn")`; if not, return
    - Read `data-index` from the button; parse to integer
    - Load array from `StorageService.loadTransactions()`, splice out the transaction at that index
    - Call `StorageService.saveTransactions()` with the updated array
    - Call `UI.renderTransactionList()` with the updated array
    - Verify empty-state message appears when the resulting array is empty
    - _Requirements: 4.3, 6.1, 6.2, 6.3_

  - [ ]* 8.2 Write property-based and unit tests for the Delete flow
    - **Property 4** (fast-check, 100 iterations): Generate arbitrary non-empty transaction arrays and a random valid index. After deletion: assert array length decreased by 1, the deleted transaction is absent, and all other transactions are preserved in relative order.
    - Tag: `// Feature: barcode-scanner-app, Property 4: Delete removes exactly the targeted transaction`
    - Edge case: delete the only transaction → empty-state message appears
    - _Requirements: 4.3, 6.2, 6.3_

- [ ] 9. Barcode scanner — camera integration (`Scanner` module)
  - [x] 9.1 Detect MediaDevices API support on page load
    - In the `DOMContentLoaded` handler, check `!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia`
    - If absent: show `#scanner-message` with the text "Your browser does not support camera access. Please enter the barcode manually."; hide or disable `#scan-btn`
    - _Requirements: 1.6_

  - [x] 9.2 Implement `Scanner.start(onDecoded)` — camera stream activation
    - Call `navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" } })`
    - On success: set `<video id="scanner-video">` `srcObject` to the stream and remove the `hidden` attribute; clear `#scanner-message`
    - On `NotAllowedError` rejection: set `#scanner-message` text to "Camera access is required for scanning." and show it
    - On any other rejection: set `#scanner-message` to a generic camera error message and show it
    - _Requirements: 1.1, 1.4_

  - [x] 9.3 Integrate ZXing and decode frames
    - After the stream is active, instantiate `new ZXingBrowser.BrowserMultiFormatReader()`
    - Call `codeReader.decodeFromVideoElement(videoEl, (result, error) => { ... })`
    - When `result` is non-null: call `onDecoded(result.getText())`; call `Scanner.stop()`
    - Verify that ZXing loaded (`window.ZXingBrowser !== undefined`) before starting; if absent, show error message and disable `#scan-btn`
    - _Requirements: 1.2, 1.3_

  - [x] 9.4 Implement the 30-second scan timeout
    - After `getUserMedia` succeeds, start `setTimeout(() => { Scanner.stop(); UI.showScanTimeoutMessage(); }, 30000)`
    - Store the timer ID; in `Scanner.stop()`, call `clearTimeout(timerId)` before stopping the stream tracks
    - _Requirements: 1.5_

  - [x] 9.5 Implement `Scanner.stop()`
    - Call `clearTimeout(timerId)` on the stored timeout
    - Call `stream.getTracks().forEach(t => t.stop())` to release the camera
    - Hide `<video id="scanner-video">` by restoring the `hidden` attribute
    - Reset the ZXing reader instance to null
    - _Requirements: 1.3, 1.5_

  - [ ]* 9.6 Write unit tests for Scanner edge cases
    - **Property 1** (fast-check, 100 iterations): Generate arbitrary decoded strings; simulate ZXing firing the decode callback with each string; assert `#barcode-input.value` equals that string and `Scanner.stop()` was called
    - Tag: `// Feature: barcode-scanner-app, Property 1: Barcode decode populates field and stops stream`
    - Unit test: `navigator.mediaDevices` absent → info message shown, `#scan-btn` hidden/disabled
    - Unit test: `getUserMedia` rejects with `NotAllowedError` → camera error message shown
    - Edge case (fake timers): advance 30 s with no decode → `Scanner.stop()` called, timeout message shown
    - _Requirements: 1.3, 1.4, 1.5, 1.6_

- [ ] 10. Checkpoint — all tests pass
  - Run all tests written so far; confirm they all pass before continuing
  - Resolve any failures before moving to the next phase

- [ ] 11. Startup wiring — load persisted transactions on `DOMContentLoaded`
  - [x] 11.1 Call `UI.renderTransactionList(StorageService.loadTransactions())` inside the `DOMContentLoaded` handler
    - Ensures previously saved transactions are displayed immediately on page load or refresh
    - _Requirements: 4.2_

  - [ ] 11.2 Verify end-to-end wiring manually
    - Scan → ZXing decode → `#barcode-input` populated → stream stopped
    - Fill form → Submit → Validator passes → transaction saved to localStorage → list re-rendered → form cleared
    - Delete button → transaction removed from localStorage → list re-rendered (or empty state shown)
    - Page refresh → `loadTransactions()` → `renderTransactionList()` shows persisted data
    - _Requirements: 1.3, 2.4, 2.6, 4.1, 4.2, 4.3_

- [ ] 12. Responsive styling and visual polish
  - [x] 12.1 Write mobile-first base styles in `css/styles.css`
    - Reset box-model (`*, *::before, *::after { box-sizing: border-box }`)
    - Base font: system-ui stack, 16 px minimum, comfortable line-height
    - Single-column form layout; inputs and select at 100% width; buttons with adequate tap-target height (≥ 44 px)
    - `.field-error` spans styled in red/error colour; hidden by default (empty string = no display)
    - `#scanner-video` at 100% width within its section; `#scanner-section` hidden by default
    - `#transaction-list` with `overflow-y: auto; max-height: 60vh`
    - _Requirements: 7.3, 9.2_

  - [x] 12.2 Add desktop breakpoint styles (`@media (min-width: 768px)`)
    - Constrain `<main>` max-width to ~600 px, centered with `margin: 0 auto`
    - Form fields remain single-column but with more generous padding/spacing
    - _Requirements: 7.4_

  - [x] 12.3 Style interactive states
    - Buttons: distinct `:hover` and `:active` states; `[disabled]` styles (reduced opacity, `cursor: not-allowed`)
    - Focused inputs: visible focus ring (do not suppress `outline` without replacement)
    - `.delete-btn`: visually distinct (e.g. text-only or small outlined button) so it doesn't dominate the list item
    - _Requirements: 9.2_

  - [x] 12.4 Style the empty-state message
    - `.empty-state` centered text, muted colour, comfortable padding
    - _Requirements: 5.4_

- [ ] 13. End-to-end verification
  - Open `index.html` via `file://` in Chrome, Firefox, Edge, and Safari — confirm no console errors and full functionality
  - Resize to 320 px width (Chrome DevTools device emulation) — confirm layout is usable with no horizontal scroll or overflow
  - Resize to 768 px+ — confirm layout is usable
  - On an Android device (or emulator), test camera scan: press Scan → grant permission → point at a barcode → confirm field populates
  - Save 3+ transactions; refresh the page; confirm all three persist and render newest-first
  - Delete each transaction; confirm the empty-state message appears after the last one is removed
  - Simulate 30-second timeout (temporarily reduce timeout to 2 s in dev) — confirm message appears
  - Open DevTools Network tab, throttle to "Fast 3G" (≈ 1.5 Mbps upload / 1.5 Mbps download); confirm page loads within 3 seconds
  - _Requirements: 1.3–1.6, 2.4, 2.6, 4.1–4.4, 5.1–5.4, 6.1–6.3, 7.1–7.4, 8.1, 8.2, 9.1–9.3_

- [ ] 14. Final checkpoint — all tests pass
  - Run the full test suite; confirm all tests pass
  - Resolve any remaining failures before marking the feature complete

---

## Notes

- Tasks marked with `*` are optional and can be skipped for a faster MVP; the app is fully functional without them
- The app uses no build tools or frameworks — all code is plain HTML, CSS, and Vanilla JavaScript
- The ZXing barcode library is loaded via a CDN `<script>` tag; no npm, no bundler
- Property-based tests use **fast-check** (run in Node/Vitest with jsdom); each property runs ≥ 100 iterations
- Each property test is tagged: `// Feature: barcode-scanner-app, Property N: <description>`
- Each task references specific requirement numbers for full traceability
- Checkpoints at tasks 5, 10, and 14 ensure incremental validation throughout the build
