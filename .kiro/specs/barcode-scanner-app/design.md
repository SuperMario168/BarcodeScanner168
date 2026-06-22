# Design Document: Barcode Scanner App

## Overview

The Barcode Scanner App is a fully client-side web application that runs in any modern browser with no backend server, no build tools, and no JavaScript framework. Users point their device camera at a barcode or QR code, fill in a short form, and save the item to a local transaction list that persists across page reloads via the browser's `localStorage` API.

The scope is deliberately minimal:
- One HTML file at the project root (`index.html`)
- One CSS file (`css/styles.css`)
- One JavaScript file (`js/app.js`)
- One CDN-loaded barcode decoding library (ZXing `@zxing/browser` via jsDelivr)

The design prioritizes **simplicity over abstraction**: no module bundlers, no ES modules, no transpilation. All JavaScript runs in a single IIFE wrapped in a `DOMContentLoaded` listener, and all logic is organized into clearly named plain-object helpers (`StorageService`, `Scanner`, `Validator`, `UI`).

---

## Architecture

### High-Level Flow

```
User Action
    │
    ▼
┌─────────────┐    scan button     ┌──────────────────┐
│  Input Form │ ──────────────────▶│  Scanner          │
│  (HTML/CSS) │◀── decoded value── │  (MediaDevices +  │
│             │                    │   ZXing library)  │
└──────┬──────┘                    └──────────────────┘
       │ submit
       ▼
┌─────────────┐
│  Validator  │──── invalid ──▶ inline error messages
│             │
└──────┬──────┘
       │ valid
       ▼
┌─────────────────┐
│  StorageService  │──▶ localStorage (JSON array)
│  (read / write) │◀── load on startup
└──────┬──────────┘
       │ updated array
       ▼
┌──────────────────┐
│  UI.render()     │──▶ Transaction List DOM
└──────────────────┘
```

### Module Responsibilities

| Module | Responsibility |
|---|---|
| `Validator` | Validates form fields; returns `true`/`false`; mutates inline error spans |
| `StorageService` | Reads/writes the transactions JSON array from/to `localStorage` |
| `Scanner` | Wraps ZXing, manages the `<video>` stream, fires a callback on decode |
| `UI` | Renders the transaction list; manages DOM state (empty state, error banners) |
| `app.js` (bootstrap) | Wires event listeners; calls `UI.renderTransactionList()` on load |

### Technology Decisions

| Decision | Choice | Rationale |
|---|---|---|
| Barcode library | `@zxing/browser` via jsDelivr CDN | Actively maintained; supports QR + many 1D symbologies; browser-native UMD build, no bundler needed |
| Storage | `localStorage` JSON array | Zero-setup, synchronous, survives page refresh, no server |
| Styling | Plain CSS with `@media` breakpoints | Meets 320 px mobile / 768 px desktop targets without a preprocessor |
| No frameworks | Vanilla JS | Matches explicit project constraint; reduces load time |

---

## Components and Interfaces

### 1. `Validator`

```js
// Returns true if all fields are valid; false otherwise.
// Mutates DOM to display/clear inline error messages.
Validator.validate(formData) → boolean
```

`formData` shape:
```js
{
  barcodeCode: string,   // trimmed value from #barcode-input
  itemName:    string,   // trimmed value from #item-name-input
  category:    string    // value from #category-select
}
```

Rules:
- `barcodeCode` must be non-empty after trimming
- `itemName` must be non-empty after trimming
- `category` must be one of `"Food"`, `"Transport"`, `"Fun"`

Error messages are placed into `<span class="field-error">` elements that are sibling elements immediately following each input/select.

### 2. `StorageService`

```js
StorageService.loadTransactions()          → Transaction[]
StorageService.saveTransactions(txArray)   → void
```

`Transaction` object:
```js
{
  barcodeCode: string,
  itemName:    string,
  category:    "Food" | "Transport" | "Fun",
  timestamp:   number   // Date.now() at time of creation
}
```

- `loadTransactions` wraps the `localStorage.getItem` + `JSON.parse` call in `try/catch`; returns `[]` on any error
- `saveTransactions` wraps `JSON.stringify` + `localStorage.setItem` in `try/catch`; on failure calls `UI.showStorageError()`

### 3. `Scanner`

```js
Scanner.start(onDecoded)   → void
Scanner.stop()             → void
```

- `start` checks for `navigator.mediaDevices` support; if absent calls `UI.showApiUnsupportedMessage()`
- Calls `getUserMedia({ video: { facingMode: 'environment' } })`; on `NotAllowedError` calls `UI.showCameraPermissionError()`
- Pipes stream to `<video id="scanner-video">`; instantiates `ZXingBrowser.BrowserMultiFormatReader`
- On successful decode: calls `onDecoded(decodedText)`, then `Scanner.stop()`
- Starts a 30-second `setTimeout`; on expiry calls `Scanner.stop()` and `UI.showScanTimeoutMessage()`
- `stop` calls `stream.getTracks().forEach(t => t.stop())` and cancels the timeout

### 4. `UI`

```js
UI.renderTransactionList(transactions)  → void
UI.showStorageError()                   → void
UI.showCameraPermissionError()          → void
UI.showApiUnsupportedMessage()          → void
UI.showScanTimeoutMessage()             → void
UI.clearScannerMessages()              → void
```

`renderTransactionList` renders into `<ul id="transaction-list">`:
- Reverses the transactions array (newest first) before rendering
- Each `<li>` contains: barcode code text, item name text, category badge, and a `<button class="delete-btn" data-index="N">Delete</button>`
- When `transactions.length === 0`: renders a single `<li class="empty-state">No items yet. Scan or enter a barcode to get started.</li>`

### 5. HTML Structure (key elements)

```
index.html
├── <header>       — app title
├── <main>
│   ├── <section id="scanner-section">
│   │   ├── <video id="scanner-video" autoplay muted playsinline>
│   │   └── <p id="scanner-message">  — timeout / permission / unsupported messages
│   ├── <form id="input-form">
│   │   ├── <label> + <input id="barcode-input"> + <span class="field-error">
│   │   ├── <label> + <input id="item-name-input"> + <span class="field-error">
│   │   ├── <label> + <select id="category-select"> + <span class="field-error">
│   │   ├── <button id="scan-btn" type="button">Scan</button>
│   │   └── <button type="submit">Save</button>
│   └── <section id="list-section">
│       ├── <p id="storage-error">  — localStorage unavailable banner
│       └── <ul id="transaction-list">
└── <script src="...zxing..."> (CDN)
    <script src="js/app.js">
```

---

## Data Models

### Transaction (runtime and stored)

```js
/**
 * @typedef {Object} Transaction
 * @property {string} barcodeCode - The decoded or manually entered barcode value
 * @property {string} itemName    - Human-readable name for the item
 * @property {"Food"|"Transport"|"Fun"} category - Classification label
 * @property {number} timestamp   - Unix ms timestamp from Date.now() at creation time
 */
```

### localStorage Schema

Key: `"barcodeTransactions"`
Value: JSON-serialized `Transaction[]`

Example:
```json
[
  {
    "barcodeCode": "978-3-16-148410-0",
    "itemName": "Penguin Classic",
    "category": "Fun",
    "timestamp": 1720000000000
  }
]
```

### FormData (transient)

```js
/**
 * @typedef {Object} FormData
 * @property {string} barcodeCode
 * @property {string} itemName
 * @property {string} category
 */
```

---

## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a system — essentially, a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees.*

**Property reflection:** Before listing properties, redundancies were identified and resolved:
- Requirements 3.1, 3.2, 3.3, 3.4, and 3.5 all describe aspects of validation. They are consolidated into one comprehensive property (Property 3) that covers validation behavior across all field combinations.
- Requirements 5.2 and 6.1 both concern what must appear in a rendered list item. They are consolidated into Property 5.
- Requirements 4.3 and 6.2 describe the same deletion behavior. They are consolidated into Property 4.
- Requirements 2.6 (form reset after save) is a distinct invariant and kept separate (Property 6).

---

### Property 1: Barcode decode populates field and stops stream

*For any* valid decoded barcode string (any non-empty string that the decoder produces), after the Scanner fires `onDecoded`, the Barcode Code input field value should equal that decoded string and the camera stream should be in a stopped state.

**Validates: Requirements 1.3**

---

### Property 2: Transaction storage round-trip

*For any* valid transaction object, calling `StorageService.saveTransactions([transaction])` and then `StorageService.loadTransactions()` should return an array containing a transaction with identical `barcodeCode`, `itemName`, `category`, and `timestamp` fields.

**Validates: Requirements 4.1, 4.2**

---

### Property 3: Validator correctness across all field combinations

*For any* combination of barcode code, item name, and category values, `Validator.validate(formData)` should return `true` if and only if all three of the following hold: `barcodeCode.trim()` is non-empty, `itemName.trim()` is non-empty, and `category` is one of `"Food"`, `"Transport"`, `"Fun"`. Furthermore, for any field that fails its constraint, an error message should be displayed adjacent to exactly that field — no more, no fewer.

**Validates: Requirements 3.1, 3.2, 3.3, 3.4, 3.5**

---

### Property 4: Delete removes exactly the targeted transaction

*For any* non-empty array of transactions stored in localStorage and any valid index `i`, after deleting the transaction at index `i`, the resulting stored array should have exactly one fewer element, should not contain the deleted transaction at any position, and all other transactions should be preserved in their original relative order.

**Validates: Requirements 4.3, 6.2**

---

### Property 5: Rendered list item completeness

*For any* transaction object, its rendered `<li>` element in the Transaction_List should contain the transaction's `barcodeCode`, `itemName`, and `category` as visible text, and should contain a delete button element with a `data-index` attribute.

**Validates: Requirements 5.2, 6.1**

---

### Property 6: Form clears after every successful save

*For any* valid transaction data submitted through the form, after the transaction is successfully saved, all three form fields (`#barcode-input`, `#item-name-input`, `#category-select`) should be empty / reset to their default blank state.

**Validates: Requirements 2.6**

---

### Property 7: Transaction list renders newest-first

*For any* array of transactions with distinct timestamps, `UI.renderTransactionList(transactions)` should render them such that the transaction with the highest timestamp appears first in the DOM and the one with the lowest timestamp appears last.

**Validates: Requirements 5.1**

---

### Property 8: Submit with all-valid inputs triggers save

*For any* combination of non-empty barcode code, non-empty item name, and valid category, pressing the Submit button should result in a new transaction being appended to `localStorage` and `UI.renderTransactionList()` being called.

**Validates: Requirements 2.4, 3.5**

---

## Error Handling

| Error Condition | Detection | User-facing Behaviour |
|---|---|---|
| `localStorage` unavailable (`SecurityError` or missing) | `try/catch` in `StorageService` | Info banner `#storage-error` shown; Save button disabled |
| `localStorage` corrupt data | `JSON.parse` throws in `loadTransactions` | Returns `[]`; no crash |
| Camera API not supported | `!navigator.mediaDevices` check at load time | Info message shown in `#scanner-message`; Scan button hidden |
| Camera permission denied | `getUserMedia` rejects with `NotAllowedError` | Inline error in `#scanner-message`: "Camera access is required for scanning." |
| 30-second scan timeout | `setTimeout` callback fires without decode | Camera stream stopped; timeout message in `#scanner-message` |
| ZXing CDN fails to load | `window.ZXingBrowser === undefined` check before Scanner.start | Scan button disabled; fallback message shown |

All user-facing error strings are kept as named constants at the top of `js/app.js` to facilitate future i18n and to make them easy to assert in tests.

---

## Testing Strategy

### Approach

The app uses two complementary test layers:

1. **Unit / property tests** — verify logic modules (`Validator`, `StorageService`, `UI.renderTransactionList`, `Scanner` callbacks) in isolation with a mocked DOM (jsdom) and mocked browser APIs
2. **Manual / smoke tests** — verify cross-browser rendering, responsive layout, camera access, and load performance

A property-based testing library is appropriate here because several core modules (`Validator`, `StorageService`, `UI.renderTransactionList`) are pure or near-pure functions whose correctness should hold across a wide range of generated inputs.

**Chosen PBT library:** [fast-check](https://fast-check.dev/) — actively maintained, works in Node with jsdom, zero build-tool requirement for the tests themselves (run via Node directly or with a lightweight test runner like Vitest).

Each property-based test is configured to run a minimum of **100 iterations**.

### Unit / Property Tests

**`Validator`**
- Property 3 (PBT, 100 iterations): Generate arbitrary combinations of `{barcodeCode, itemName, category}` values (using `fc.string()` and `fc.constantFrom(...)`). Assert that `validate()` returns the correct boolean and that error spans reflect exactly the invalid fields.

**`StorageService`**
- Property 2 (PBT, 100 iterations): Generate arbitrary `Transaction` objects (`fc.record({...})`). Assert round-trip save/load identity.
- Example: `loadTransactions()` returns `[]` when `localStorage` is empty.
- Example: `loadTransactions()` returns `[]` when stored value is corrupt JSON.
- Example: `localStorage` unavailable → storage error banner shown, Save button disabled.

**`UI.renderTransactionList`**
- Property 5 (PBT, 100 iterations): Generate arbitrary transaction arrays (`fc.array(fc.record({...}))`). Assert each rendered `<li>` contains all required fields and a delete button with correct `data-index`.
- Property 7 (PBT, 100 iterations): Generate transaction arrays with distinct timestamps. Assert rendered DOM order is newest-first.
- Example: empty array → empty-state message rendered.

**`Scanner` (mocked ZXing + mocked MediaDevices)**
- Property 1 (PBT, 100 iterations): Generate arbitrary decoded strings. Assert `#barcode-input` value equals string and stream is stopped.
- Example: `MediaDevices` API absent → info message shown, Scan button hidden.
- Example: Permission denied (`NotAllowedError`) → camera error message displayed.
- Edge case: 30-second timeout (fake timers) → stream stopped, timeout message shown.

**Save flow (integration of Validator + StorageService + UI)**
- Property 8 (PBT, 100 iterations): Generate valid form data combinations. Assert transaction added to localStorage and list re-rendered.
- Property 6 (PBT, 100 iterations): After save with any valid inputs, assert all form fields are cleared.

**Delete flow (integration of StorageService + UI)**
- Property 4 (PBT, 100 iterations): Generate arbitrary transaction arrays (length ≥ 1) and a random valid index. Assert post-deletion invariants (length reduced, correct item removed, order preserved).
- Edge case: delete last item → empty-state message shown.

### Tag Format

Each property test is tagged with a comment:

```js
// Feature: barcode-scanner-app, Property 3: Validator correctness across all field combinations
```

### Manual / Smoke Tests

| Check | How |
|---|---|
| Loads without server (file:// protocol) | Open `index.html` directly in Chrome, Firefox, Edge, Safari |
| Responsive at 320 px | Chrome DevTools device emulation |
| Responsive at 768 px+ | Resize browser window |
| Camera scan on Android | Open on physical device via local network or USB debugging |
| All assets load within 3 s on 10 Mbps | Chrome DevTools Network tab throttled to "Fast 3G" |
| localStorage round-trip across refresh | Save a transaction, refresh, verify it appears |
| Visual hierarchy / typography | Visual review |
