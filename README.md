# MAK Motorcycles website

Static site in `docs/` served by GitHub Pages. Stock is rebuilt daily (07:00 UK) by
`scripts/sync.py`, which pulls `gdrive:Awais pics` — one folder per bike.

- Folder name = bike title (e.g. `2020 Yamaha XMAX 125`); add `SOLD` to the name to mark it sold.
- Any .txt / Google Doc / .docx in the folder = description. Lines like `Price: £2,995`,
  `Mileage: 12,870`, `MOT: Aug 2027` become spec rows.
- A photo with `cover` in the name becomes the main image (or set it in `overrides.json`).
- Delete the folder to remove the bike.
- Contact details: `docs/config.json`.
