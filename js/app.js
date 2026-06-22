/* Barcode Scanner App */

document.addEventListener('DOMContentLoaded', (function () {
  'use strict';

  // ─── Error message constants ───────────────────────────────────────────────
  const MSG_CAMERA_UNSUPPORTED = 'Your browser does not support camera access. Please enter the barcode manually.';
  const MSG_CAMERA_PERMISSION  = 'Camera access is required for scanning.';
  const MSG_CAMERA_ERROR       = 'An error occurred while accessing the camera. Please try again.';
  const MSG_SCAN_TIMEOUT       = 'No barcode detected within 30 seconds. Please try again or enter the code manually.';
  const MSG_ZXING_UNAVAILABLE  = 'Barcode scanning library failed to load. Please enter the code manually.';
  const MSG_STORAGE_ERROR      = 'Local storage is unavailable. Data cannot be persisted and will be lost on page reload.';
  const MSG_NO_ITEMS           = 'No items yet. Scan or enter a barcode to get started.';

  // ─── Validator ────────────────────────────────────────────────────────────
  const VALID_CATEGORIES = ['Food', 'Transport', 'Fun'];

  const Validator = {
    /**
     * Validates all three form fields.
     * Clears any previous error messages, then sets an error message on each
     * invalid field. Returns true only when all fields are valid.
     *
     * @param {{ barcodeCode: string, itemName: string, category: string }} formData
     * @returns {boolean}
     */
    validate(formData) {
      // Clear all field-error spans first
      document.getElementById('barcode-error').textContent   = '';
      document.getElementById('item-name-error').textContent = '';
      document.getElementById('category-error').textContent  = '';

      let isValid = true;

      if (formData.barcodeCode.trim() === '') {
        document.getElementById('barcode-error').textContent = 'Barcode Code is required.';
        isValid = false;
      }

      if (formData.itemName.trim() === '') {
        document.getElementById('item-name-error').textContent = 'Item Name is required.';
        isValid = false;
      }

      if (!VALID_CATEGORIES.includes(formData.category)) {
        document.getElementById('category-error').textContent = 'Please select a valid category (Food, Transport, or Fun).';
        isValid = false;
      }

      return isValid;
    }
  };

  // ─── StorageService ───────────────────────────────────────────────────────
  const STORAGE_KEY = 'barcodeTransactions';

  const StorageService = {
    /**
     * Loads the saved transactions array from localStorage.
     * Returns an empty array on any error (missing key, corrupt JSON,
     * SecurityError, or any other exception).
     *
     * @returns {Transaction[]}
     */
    loadTransactions() {
      try {
        const raw = localStorage.getItem(STORAGE_KEY);
        if (raw === null) {
          return [];
        }
        return JSON.parse(raw);
      } catch (_err) {
        return [];
      }
    },

    /**
     * Persists the given transactions array to localStorage.
     * On failure (SecurityError, quota exceeded, etc.) shows the storage
     * error banner and disables the Save button.
     *
     * @param {Transaction[]} txArray
     */
    saveTransactions(txArray) {
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(txArray));
      } catch (_err) {
        UI.showStorageError();
        const saveBtn = document.getElementById('save-btn');
        if (saveBtn) {
          saveBtn.disabled = true;
        }
      }
    }
  };

  // ─── UI ───────────────────────────────────────────────────────────────────
  const UI = {
    /**
     * Clears and re-renders the transaction list, newest-first.
     * @param {Transaction[]} transactions
     */
    renderTransactionList(transactions) {
      const listEl = document.getElementById('transaction-list');
      listEl.innerHTML = '';

      if (transactions.length === 0) {
        const li = document.createElement('li');
        li.className = 'empty-state';
        li.textContent = MSG_NO_ITEMS;
        listEl.appendChild(li);
        return;
      }

      // Reverse a copy so we render newest-first, but preserve original indices
      const reversed = transactions.slice().reverse();
      reversed.forEach(function (tx, reversedIdx) {
        // Map back to the original stored array index
        const originalIndex = transactions.length - 1 - reversedIdx;

        const li = document.createElement('li');

        const barcodeSpan = document.createElement('span');
        barcodeSpan.className = 'tx-barcode';
        barcodeSpan.textContent = tx.barcodeCode;

        const nameSpan = document.createElement('span');
        nameSpan.className = 'tx-name';
        nameSpan.textContent = tx.itemName;

        const categorySpan = document.createElement('span');
        categorySpan.className = 'tx-category';
        categorySpan.textContent = tx.category;

        const deleteBtn = document.createElement('button');
        deleteBtn.className = 'delete-btn';
        deleteBtn.dataset.index = originalIndex;
        deleteBtn.textContent = 'Delete';

        li.appendChild(barcodeSpan);
        li.appendChild(nameSpan);
        li.appendChild(categorySpan);
        li.appendChild(deleteBtn);

        listEl.appendChild(li);
      });
    },

    /** Shows the storage error banner. */
    showStorageError() {
      const el = document.getElementById('storage-error');
      el.textContent = MSG_STORAGE_ERROR;
      el.removeAttribute('hidden');
    },

    /** Shows the camera permission error in the scanner message area. */
    showCameraPermissionError() {
      const el = document.getElementById('scanner-message');
      el.textContent = MSG_CAMERA_PERMISSION;
      el.removeAttribute('hidden');
    },

    /** Shows the camera API unsupported message in the scanner message area. */
    showApiUnsupportedMessage() {
      const el = document.getElementById('scanner-message');
      el.textContent = MSG_CAMERA_UNSUPPORTED;
      el.removeAttribute('hidden');
    },

    /** Shows the scan timeout message in the scanner message area. */
    showScanTimeoutMessage() {
      const el = document.getElementById('scanner-message');
      el.textContent = MSG_SCAN_TIMEOUT;
      el.removeAttribute('hidden');
    },

    /** Hides and clears the scanner message area. */
    clearScannerMessages() {
      const el = document.getElementById('scanner-message');
      el.textContent = '';
      el.setAttribute('hidden', '');
    }
  };

  // ─── Scanner ──────────────────────────────────────────────────────────────
  let _stream     = null;
  let _timeoutId  = null;
  let _codeReader = null;

  const Scanner = {
    /**
     * Starts the camera stream and barcode decode loop.
     * Calls onDecoded(decodedText) when a barcode is successfully read.
     * @param {function(string): void} onDecoded
     */
    start(onDecoded) {
      // Check ZXing library is available
      // We log detected globals to help debug CDN/global-name issues on GitHub Pages.
      console.log('[BarcodeScanner168] window.ZXingBrowser =', window.ZXingBrowser);
      console.log('[BarcodeScanner168] window.ZXing =', window.ZXing);

      const hasZXingBrowser = !!window.ZXingBrowser;
      if (!hasZXingBrowser) {
        const msgEl = document.getElementById('scanner-message');
        msgEl.textContent = MSG_ZXING_UNAVAILABLE;
        msgEl.removeAttribute('hidden');
        const scanBtn = document.getElementById('scan-btn');
        if (scanBtn) { scanBtn.disabled = true; }

        // Additional debug hint for developers.
        console.warn('[BarcodeScanner168] ZXingBrowser is missing. Check the ZXing CDN script load in DevTools → Network for @zxing/browser.');
        return;
      }


      // Check MediaDevices API support
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        UI.showApiUnsupportedMessage();
        const scanBtn = document.getElementById('scan-btn');
        if (scanBtn) { scanBtn.hidden = true; }
        return;
      }

      navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } })
        .then(function (stream) {
          _stream = stream;

          const videoEl = document.getElementById('scanner-video');
          videoEl.srcObject = _stream;
          videoEl.removeAttribute('hidden');

          UI.clearScannerMessages();

          // 30-second timeout
          _timeoutId = setTimeout(function () {
            Scanner.stop();
            UI.showScanTimeoutMessage();
          }, 30000);

          // Instantiate ZXing reader and start decode loop
          _codeReader = new ZXingBrowser.BrowserMultiFormatReader();
          _codeReader.decodeFromVideoElement(videoEl, function (result, err) {
            if (result) {
              onDecoded(result.getText());
              Scanner.stop();
            }
          });
        })
        .catch(function (err) {
          if (err && err.name === 'NotAllowedError') {
            UI.showCameraPermissionError();
          } else {
            const msgEl = document.getElementById('scanner-message');
            msgEl.textContent = MSG_CAMERA_ERROR;
            msgEl.removeAttribute('hidden');
          }
        });
    },

    /** Stops the camera stream and decode loop. */
    stop() {
      clearTimeout(_timeoutId);
      _timeoutId = null;

      if (_codeReader !== null) {
        _codeReader.reset();
        _codeReader = null;
      }

      if (_stream !== null) {
        _stream.getTracks().forEach(function (t) { t.stop(); });
        _stream = null;
      }

      const videoEl = document.getElementById('scanner-video');
      if (videoEl) {
        videoEl.setAttribute('hidden', '');
      }
    }
  };

  // ─── Bootstrap (init) ─────────────────────────────────────────────────────
  return function init() {
    // Task 11.1 — Check MediaDevices API support on load
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      UI.showApiUnsupportedMessage();
      const scanBtn = document.getElementById('scan-btn');
      if (scanBtn) {
        scanBtn.disabled = true;
        scanBtn.hidden = true;
      }
    }

    // Task 7.1 — Wire save form submission
    document.getElementById('input-form').addEventListener('submit', function (event) {
      event.preventDefault();

      const barcodeCode = document.getElementById('barcode-input').value.trim();
      const itemName    = document.getElementById('item-name-input').value.trim();
      const category    = document.getElementById('category-select').value;

      const formData = { barcodeCode, itemName, category };

      if (!Validator.validate(formData)) {
        return;
      }

      const tx = {
        barcodeCode,
        itemName,
        category,
        timestamp: Date.now()
      };

      const txs = StorageService.loadTransactions();
      txs.push(tx);
      StorageService.saveTransactions(txs);

      UI.renderTransactionList(StorageService.loadTransactions());

      // Clear the form
      document.getElementById('barcode-input').value    = '';
      document.getElementById('item-name-input').value  = '';
      document.getElementById('category-select').value  = '';
    });

    // Task 8.1 — Wire delegated delete click
    document.getElementById('transaction-list').addEventListener('click', function (event) {
      if (!event.target.matches('.delete-btn')) { return; }

      const idx = parseInt(event.target.dataset.index, 10);
      const txs = StorageService.loadTransactions();
      txs.splice(idx, 1);
      StorageService.saveTransactions(txs);

      UI.renderTransactionList(txs);
    });

    // Task 9.1 — Wire scan button
    document.getElementById('scan-btn').addEventListener('click', function () {
      Scanner.start(function (decodedText) {
        document.getElementById('barcode-input').value = decodedText;
      });
    });

    // Task 11.1 — Render persisted transactions on page load
    UI.renderTransactionList(StorageService.loadTransactions());
  };
}()));
