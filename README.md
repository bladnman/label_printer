# Label Printer

A free, browser-based label designer for Phomemo thermal printers — actively focused on the **Phomemo D50** (44×16mm labels). No drivers, no apps — just connect via Bluetooth or USB and print.

**Live app:** [https://label.metal-sole.com](https://label.metal-sole.com) *(hosted on Cloudflare Workers Static Assets)*

> This project is a fork of [yaddran/thermal-print](https://github.com/yaddran/thermal-print), which built a clever web-based printing tool for Phomemo printers. If you're looking for a focused, well-maintained tool for printing images to your Phomemo, **go check out the original** — it does the job well. This fork goes in a different direction: a full visual label designer with a lot more features bolted on.

![Label Printer](docs/screenshot.png)

## What You Can Do

- **Design labels visually** — drag, resize, rotate, group, layer, undo/redo
- **Text** with system fonts, styles, and alignment
- **Images**, **barcodes** (Code128, EAN-13, UPC-A, Code39), **QR codes**, and **shapes** with fills and strokes
- **Templates** with `{{variables}}` — import a CSV and batch-print a whole sheet
- **Multi-label rolls** — clone or individually design zones across a roll
- **Instant expressions** — `[[date]]`, `[[time]]`, custom formats that evaluate at print time
- **Export** to PDF, PNG, or JSON
- **Dither preview** — see exactly what the thermal printer will output
- **Mobile-friendly** — full touch UI with gestures on Android Chrome
- **Auto-reconnect** — remembers your last printer and reconnects automatically

## Supported Printers

Works with most Phomemo printer families. The app auto-detects your model from the Bluetooth device name and configures the right protocol, print width, and label presets.

- **Tape** — P12, P12 Pro, A30
- **M02-series** — M02, M02S, M02X, M02 Pro
- **M-series** — M03, M04S, M110, M120, M200, M220, M221, M250, M260, T02
- **D-series** — D30, D35, **D50** *(primary target — 44×16mm max printable height)*, D110, Q30, Q30S
- **PM-241** — 4-inch shipping labels (USB only, TSPL protocol)

If auto-detection doesn't work (some printers report a serial number instead of a model name), you can pick your model manually in Print Settings.

## Getting Started

### Use online

Open [https://label.metal-sole.com](https://label.metal-sole.com) in Chrome or Edge (hosted on Cloudflare Workers Static Assets).

### Run locally

Web Bluetooth requires HTTPS or localhost:

```bash
npm install
npm run dev
```

Then open [http://localhost:5173](http://localhost:5173) in Chrome or Edge.

### Build & test

```bash
npm run build   # Build production bundle into dist/
npm test        # Run Playwright end-to-end tests (npx playwright test)
```

### Use it

1. Click **Connect** to pair your printer via Bluetooth (or USB for PM-241)
2. Design your label
3. Hit **Print**

## Browser Requirements

- Chrome, Edge, or another Chromium-based browser
- Mobile: Android Chrome works great; iOS doesn't support Web Bluetooth

## Acknowledgments

This project wouldn't exist without the work of others:

- [yaddran/thermal-print](https://github.com/yaddran/thermal-print) — the original project this was forked from
- [vivier/phomemo-tools](https://github.com/vivier/phomemo-tools) — CUPS driver with reverse-engineered protocol docs
- [JsBarcode](https://github.com/lindell/JsBarcode), [qrcode](https://github.com/soldair/node-qrcode), [jsPDF](https://github.com/parallax/jsPDF) — libraries used for barcode, QR, and PDF generation

## License

MIT
