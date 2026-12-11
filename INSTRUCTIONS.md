# Label Printer - Project Instructions

## Hardware

- **Printer:** Phomemo D50 label maker
- **Connection:** Bluetooth Low Energy (BLE)
- **BLE device name:** Advertises as "D50" (serial prefix Q136E48A)
- **Printer type code:** 182 (0xB6)
- **Protocol:** D-series (ESC/POS with rotation)

## D50 Label Constraints

**CRITICAL: The Phomemo D50 is 180 DPI (7.0866 dots/mm) with a 128-dot (16-byte = 18.06 mm) thermal printhead.**

- The D50 is **180 DPI** — NOT 203 DPI (`8 dots/mm`). Sending 203 DPI rasters prints 1.1289× too large (`35mm → 39.5mm`, `16mm → 18.06mm`).
- Because the printhead is **128 dots (16 bytes)** wide, the D-series rotated raster header `widthBytes` MUST NEVER exceed `16` bytes:
  - Previously, at 203 DPI (`8 dots/mm`), `16mm × 8 = 128 dots (16 bytes)` worked while `17mm × 8 = 136 dots (17 bytes)` triggered `0xB8` (`print status -1`) silent failure — which made it look like a 16mm physical limit.
  - At the true **180 DPI** (`7.0866 dots/mm`), the printable band is **18.06 mm** (`128 dots = 16 bytes`).
- Physical labels up to **18 mm** tall (e.g., `40×18mm`, `44×16mm`) print full height (`≤ 128 dots`, `widthBytes ≤ 16`).
- Taller physical rolls like **40×20mm (1.6" × 0.8")** or **50×19mm (2" × 0.75")** are fully supported: the app automatically **center-crops the 180 DPI raster vertically to 128 dots (16 bytes)** before rotating and sending to the D50 (e.g., trimming ~1 mm of unprintable margin top and bottom on a 20 mm roll), keeping every print `0xB8`-safe.

## Architecture

- Pure client-side web app (vanilla JS + Tailwind CSS + Vite)
- No backend, no server-side code
- Printer communication: Web Bluetooth API (BLE) + WebUSB
- Data storage: browser localStorage only
- Deployed as static files on Cloudflare Workers Static Assets (`https://label.metal-sole.com`, `npm run deploy` via `wrangler.jsonc`)
- The unused `src-tauri/` scaffold has been removed

## Tauri Status

The unused `src-tauri/` scaffold has been removed. Tauri uses WKWebView (Safari engine) on macOS, which does NOT support Web Bluetooth and could not connect to printers. The web version in Chrome is the sole supported and fully functional version.

## Testing Prints

- Always test with the smallest reasonable label size first
- The D50 accepts data and reports "Print complete!" even when the print actually fails
- Check for print status -1 (0xB8) in BLE responses to detect actual failures
- When debugging print issues, check raster data is non-zero before investigating protocol issues

## BLE Query Responses

The D50 responds to all standard Phomemo queries:
- Battery, paper status, firmware, serial, label type, cover status, version, MAC, power
- Label query returns type 2 ("Label") but does NOT report label dimensions
- There is no way to auto-detect label size from the printer

## Console Logging

- BLE ACK responses (01 01) and raw BLE hex dumps are suppressed by default
- Uncomment in ble.js handleNotification() to re-enable for debugging
