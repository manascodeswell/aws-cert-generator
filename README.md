# AWS Community Day — Automatic Certificate Generator

A simple, **zero-dependency** browser-based certificate generator built for **AWS Student Community Day 2026** (Task #6).

Open `index.html` in any browser — no installs, no backend, and no external libraries required.

---

## Features

- **3 Certificate Templates:** **Obsidian Dark**, **Summit Light**, and **Cloud Aurora**
- **Live Customization:** Edit event title, heading, ID prefix, venue, QR verification URL, and signatory names/titles
- **Bulk CSV Import:** Load a participant list (`name,email,role,track,issued_date,organization`) or start with 12 included dummy records
- **Participant Manager:** Search, filter by role (`Winner`, `Speaker`, `Organizer`, `Volunteer`, `Participant`), add new entries, or delete rows
- **Scannable QR Codes:** Pure-JS ISO/IEC 18004 QR code generator (`qr.js`) rendered directly onto each certificate
- **One-Click Exports:**
  - Single certificate as **PNG** (`2000 × 1414`)
  - Single certificate as **PDF** (A4 landscape)
  - All certificates as a **`.zip`** bundle (includes `registry.json`)
  - Participant **Registry CSV & JSON**
- **Verify ID Tab:** Look up any generated Certificate ID against the currently loaded list

---

## Project Structure

```
aws/
├── index.html                  # Main web app (open in any browser)
├── styles.css                  # Styling and responsive layout
├── app.js                      # Canvas renderer, CSV parser, PDF/ZIP export, verify tab
├── qr.js                       # Pure-JS QR code generator (offline, no CDN)
├── data/
│   ├── sample_participants.csv # 12 dummy participant records
│   └── sample_participants.json
└── output/
    ├── certificates/           # 12 sample PNG certificates across all 3 themes
    ├── registry.json           # Sample verification registry
    └── registry.csv
```

---

## Quick Start

1. Double-click **`index.html`** to open it in Chrome, Edge, Firefox, or Safari.
2. Pick a template (**Obsidian Dark**, **Summit Light**, or **Cloud Aurora**).
3. Go to the **Participants** tab to import your own CSV or edit the 12 dummy entries.
4. Back in **Certificate Studio**, click **Download PNG**, **Download PDF**, or **Generate All (.zip)**.
5. Test any Certificate ID inside the **Verify ID** tab.

All dummy data uses placeholder `@example.com` emails.
