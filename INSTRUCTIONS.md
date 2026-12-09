# Label Printer - Project Instructions

## Hardware

- **Printer:** Phomemo D50 label maker
- **Connection:** Bluetooth Low Energy (BLE)
- **BLE device name:** Advertises as "D50" (serial prefix Q136E48A)
- **Printer type code:** 182 (0xB6)
- **Protocol:** D-series (ESC/POS with rotation)

## D50 Label Constraints

**CRITICAL: The D50 has a maximum print height of 16mm.**

- Physical labels are 2" x 3/4" (approx 50.8mm x 19mm)
- But the printer will silently fail / reject any print job with height > 16mm
- The working label size is **44x16mm** (confirmed after extensive testing)
- Sizes like 50x20, 30x17, or anything with height > 16mm will send data but nothing prints
- The printer responds with print status -1 (0xB8 = failure) for oversized labels
- 30x15 and 30x16 work; 30x17 does not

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
