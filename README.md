# OfBusiness & Oxyzo SME Credit Stress, Working-Capital & Valuation Radar

A static, zero-login executive intelligence radar built from **100% live-scraped December 2026 public Indian corporate filings** — zero synthetic data, every row 1-click verifiable on CRISIL Ratings or Screener.in.

## Live Scraped Datasets
1. **CRISIL Ratings Live Q4 2026 Tape (`data/sme_radar.json`)** — Scraped via `scripts/scrape_crisil.py`:
   - **3,500 live rating actions** (`Nov 04 – Dec 17, 2026`) tracking India's SME Upgrade/Downgrade pulse and `Issuer Not Cooperating (INC)` opacity wave (`1,898` INC actions = `54.2%`).
   - **58+ deep-parsed Downgraded, Defaulted (`CRISIL D`), and Negative-Outlook operating companies** with FY25/FY26 revenue, rated bank facilities (₹ Cr), GCA/Debtor days, bank limit utilisation %, verbatim stress triggers, and permanent CRISIL rationale links.
2. **Screener.in Listed Vertical & Customer Barometer (`data/screener_universe.json`)** — Scraped via `scripts/scrape_screener.py`:
   - **34 listed Indian vertical peers & EPC customer barometers** across OfBusiness’s 5 operating verticals (**Apparel & Textiles, Food & Agro Processing, Chemicals & Polymers, Metals & Steel, Infra & EPC Contractors**) plus **Oxyzo NBFC Comps** — tracking FY24 → FY26 Debtor Days, Cash Conversion Cycles, FY26 OPM %, ROCE %, and live Dec 2026 P/E & P/B multiples.

## Run Locally / Refresh Scrapes

```bash
python3 scripts/scrape_crisil.py
python3 scripts/scrape_screener.py
python3 -m http.server 8080
```

---
*Built independently by Lakshay Papneja (`lakshaypapneja.me`) from public CRISIL Ratings & Screener.in data. Not affiliated with OFB Tech Ltd. (OfBusiness) or Oxyzo Financial Services.*
