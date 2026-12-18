#!/usr/bin/env python3
"""
Politely scrapes live FY24-FY26 financials, working-capital days (Debtor Days, Inventory Days,
Cash Conversion Cycle), OPM %, ROCE %, and live Dec 2026 P/E & P/B multiples from Screener.in
across OfBusiness's 5 core operating verticals + Oxyzo NBFC comps.
Uses polite pacing (4s delay + automatic 429 exponential backoff) and incremental saving.
"""

import html as htmllib
import json
import re
import subprocess
import time
from collections import defaultdict
from datetime import datetime
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DATA_DIR = ROOT / "data"
DATA_DIR.mkdir(parents=True, exist_ok=True)
OUT_PATH = DATA_DIR / "screener_universe.json"

UA = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36"

# Curated 32-company core universe: 5-6 high-relevance peers per OfBusiness vertical + 4 Oxyzo NBFC comps
UNIVERSE = [
    # 1. Apparel & Textiles (Indian Designs peers — 6)
    ("GOKEX", "Apparel & Textiles", "Woven & outerwear apparel exporter (US/EU brands)"),
    ("PGIL", "Apparel & Textiles", "Global apparel manufacturing & sourcing (Pearl Global)"),
    ("KPRMILL", "Apparel & Textiles", "Integrated knitted garment & yarn exporter"),
    ("SPAL", "Apparel & Textiles", "Knitted apparel exporter (S.P. Apparels)"),
    ("WELSPUNLIV", "Apparel & Textiles", "Home textiles exporter (towels, bed linen)"),
    ("ARVIND", "Apparel & Textiles", "Denim, woven fabrics & garment exports"),

    # 2. Food & Agro Processing / Botanical Extracts (Elixir Extracts & Koeleman peers — 6)
    ("AVTNPL", "Food & Agro Processing", "Spice oleoresins, marigold & plant extracts exporter"),
    ("ADFFOODS", "Food & Agro Processing", "Ethnic processed foods & sauces exporter"),
    ("LTFOODS", "Food & Agro Processing", "Basmati rice & specialty agro foods"),
    ("KRBL", "Food & Agro Processing", "Integrated basmati rice processing & exports"),
    ("GAEL", "Food & Agro Processing", "Maize starch, agro processing & derivatives"),
    ("BCLIND", "Food & Agro Processing", "Edible oils, grain distillery & ethanol"),

    # 3. Chemicals & Polymers (Ethyl acetate, solvents, polymers & packaging — 6)
    ("JUBLINGREA", "Chemicals & Polymers", "Ethyl acetate, acetic anhydride & specialty chemicals"),
    ("LXCHEM", "Chemicals & Polymers", "Ethyl acetate & acetyl intermediates (Laxmi Organic)"),
    ("DEEPAKNTR", "Chemicals & Polymers", "Phenol, acetone & chemical intermediates"),
    ("FINEORG", "Chemicals & Polymers", "Oleochemicals & polymer additives"),
    ("PRINCEPIPE", "Chemicals & Polymers", "PVC / HDPE / CPVC polymer pipes"),
    ("UFLEX", "Chemicals & Polymers", "Flexible polymer packaging & BOPP films"),

    # 4. Metals & Steel (Value-added steel, pipes, forgings — SMW / Noble Steels peers — 6)
    ("APLAPOLLO", "Metals & Steel", "Structural steel tubes & ERW pipes"),
    ("SHYAMMETL", "Metals & Steel", "Integrated long steel, billets, pellets & ferro alloys"),
    ("GPIL", "Metals & Steel", "Sponge iron, pellets & value-added steel"),
    ("JTLIND", "Metals & Steel", "ERW steel pipes & galvanized tubes"),
    ("RKFORGE", "Metals & Steel", "Steel forgings for auto, railways & infra"),
    ("GOODLUCK", "Metals & Steel", "Engineered steel structures, pipes & forgings"),

    # 5. Infra & EPC Contractors (Oxyzo borrower-sector DSO & working-capital barometer — 6)
    ("NCC", "Infra & EPC Contractors", "Diversified roads, water, buildings & railways EPC"),
    ("PNCINFRA", "Infra & EPC Contractors", "Highways, bridges & Jal Jeevan water EPC"),
    ("KNRCON", "Infra & EPC Contractors", "Highways & irrigation EPC contractor"),
    ("HGINFRA", "Infra & EPC Contractors", "Roads, railways & solar EPC contractor"),
    ("DBL", "Infra & EPC Contractors", "Roads, mining & infra EPC (Dilip Buildcon)"),
    ("PSPPROJECT", "Infra & EPC Contractors", "Industrial & institutional civil EPC"),

    # 6. NBFC Comps (Oxyzo peer valuation benchmark — 4)
    ("FIVESTAR", "NBFC Comps (Oxyzo)", "Small-business secured SME lender"),
    ("UGROCAP", "NBFC Comps (Oxyzo)", "Data-tech MSME & supply-chain lender"),
    ("SBFC", "NBFC Comps (Oxyzo)", "MSME secured business loans NBFC"),
    ("CHOLAFIN", "NBFC Comps (Oxyzo)", "Diversified vehicle & SME NBFC"),
]


def fetch_with_status(url: str) -> tuple[int, str]:
    try:
        out = subprocess.check_output(
            ["curl", "-sL", "--max-time", "15", "-A", UA, "-w", "\n__HTTP_CODE__:%{http_code}", url],
            stderr=subprocess.DEVNULL,
        ).decode("utf-8", "ignore")
        parts = out.rsplit("\n__HTTP_CODE__:", 1)
        body = parts[0]
        code = int(parts[1].strip()) if len(parts) == 2 and parts[1].strip().isdigit() else 0
        return code, body
    except Exception:
        return 0, ""


def parse_num(s: str):
    if not s:
        return None
    s = s.replace(",", "").replace("%", "").replace("+", "").strip()
    m = re.search(r"-?\d+(?:\.\d+)?", s)
    if not m:
        return None
    try:
        return float(m.group(0))
    except ValueError:
        return None


def parse_table_rows(section_html: str) -> tuple[list[str], dict[str, list[str]]]:
    rows = re.findall(r"<tr[^>]*>(.*?)</tr>", section_html, re.S)
    headers = []
    data = {}
    for r in rows:
        cells = [
            htmllib.unescape(re.sub(r"\s+", " ", re.sub(r"<[^>]+>", "", c))).strip()
            for c in re.findall(r"<t[dh][^>]*>(.*?)</t[dh]>", r, re.S)
        ]
        if not cells:
            continue
        if not headers and any("Mar 202" in c for c in cells):
            headers = cells
            continue
        key = cells[0].replace("\xa0", " ").replace("+", "").strip()
        if key:
            data[key] = cells[1:]
    return headers, data


def scrape_company(sym: str, vertical: str, desc: str) -> dict | None:
    for suffix in ("consolidated/", ""):
        url = f"https://www.screener.in/company/{sym}/{suffix}"
        for attempt in range(3):
            code, html = fetch_with_status(url)
            if code == 429:
                wait = 12 * (attempt + 1)
                print(f"    [429] {sym} rate-limited, cooling {wait}s...", flush=True)
                time.sleep(wait)
                continue
            break
        if code == 200 and 'id="profit-loss"' in html and len(html) > 6000:
            break
        if code == 404 and suffix == "consolidated/":
            time.sleep(2.5)
            continue
    else:
        return None

    name_m = re.search(r"<h1[^>]*>(.*?)</h1>", html, re.S)
    name = htmllib.unescape(re.sub(r"<[^>]+>", "", name_m.group(1))).strip() if name_m else sym

    top_raw = re.findall(
        r'<span class="name">\s*(.*?)\s*</span>.*?<span class="number">(.*?)</span>',
        html,
        re.S,
    )
    top = {}
    for k, v in top_raw:
        k_clean = re.sub(r"\s+", " ", htmllib.unescape(re.sub(r"<[^>]+>", "", k))).strip().lower()
        top[k_clean] = parse_num(v)

    mcap = top.get("market cap")
    pe = top.get("stock p/e")
    roce = top.get("roce")
    roe = top.get("roe")
    price = top.get("current price")
    bv = top.get("book value")
    pb = round(price / bv, 2) if (price and bv and bv > 0) else None

    pl_m = re.search(r'id="profit-loss".*?</section>', html, re.S)
    sales_fy24 = sales_fy25 = sales_fy26 = sales_ttm = None
    opm_fy24 = opm_fy25 = opm_fy26 = opm_ttm = None
    pat_fy26 = None

    if pl_m:
        hdrs, rows = parse_table_rows(pl_m.group(0))
        cols = hdrs[1:] if len(hdrs) > 1 else []
        sales_row = rows.get("Sales") or rows.get("Revenue")
        opm_row = rows.get("OPM %") or rows.get("Financing Margin %")
        pat_row = rows.get("Net Profit")

        def get_by_col(row, col_label):
            if not row:
                return None
            for idx, ch in enumerate(cols):
                if col_label in ch and idx < len(row):
                    return parse_num(row[idx])
            return None

        sales_fy24 = get_by_col(sales_row, "Mar 2024")
        sales_fy25 = get_by_col(sales_row, "Mar 2025")
        sales_fy26 = get_by_col(sales_row, "Mar 2026")
        sales_ttm = get_by_col(sales_row, "TTM")
        opm_fy24 = get_by_col(opm_row, "Mar 2024")
        opm_fy25 = get_by_col(opm_row, "Mar 2025")
        opm_fy26 = get_by_col(opm_row, "Mar 2026")
        opm_ttm = get_by_col(opm_row, "TTM")
        pat_fy26 = get_by_col(pat_row, "Mar 2026") or get_by_col(pat_row, "TTM")

    rat_m = re.search(r'id="ratios".*?</section>', html, re.S)
    deb_fy24 = deb_fy25 = deb_fy26 = None
    inv_fy26 = ccc_fy24 = ccc_fy26 = wc_fy26 = None
    if rat_m:
        hdrs, rows = parse_table_rows(rat_m.group(0))
        cols = hdrs[1:] if len(hdrs) > 1 else []

        def get_r(row_key, col_label):
            row = rows.get(row_key)
            if not row:
                return None
            for idx, ch in enumerate(cols):
                if col_label in ch and idx < len(row):
                    return parse_num(row[idx])
            return None

        deb_fy24 = get_r("Debtor Days", "Mar 2024")
        deb_fy25 = get_r("Debtor Days", "Mar 2025")
        deb_fy26 = get_r("Debtor Days", "Mar 2026")
        inv_fy26 = get_r("Inventory Days", "Mar 2026")
        ccc_fy24 = get_r("Cash Conversion Cycle", "Mar 2024")
        ccc_fy26 = get_r("Cash Conversion Cycle", "Mar 2026")
        wc_fy26 = get_r("Working Capital Days", "Mar 2026")

    rev_latest = sales_fy26 or sales_ttm or sales_fy25
    if not rev_latest or not mcap:
        return None

    opm_latest = opm_fy26 if opm_fy26 is not None else (opm_ttm if opm_ttm is not None else opm_fy25)
    rev_yoy = round(((sales_fy26 / sales_fy25) - 1) * 100, 1) if (sales_fy26 and sales_fy25 and sales_fy25 > 0) else None
    deb_delta_2yr = round(deb_fy26 - deb_fy24, 0) if (deb_fy26 is not None and deb_fy24 is not None) else None

    return {
        "symbol": sym,
        "company": name,
        "vertical": vertical,
        "description": desc,
        "mcap_cr": round(mcap, 0),
        "pe": round(pe, 1) if pe and 0 < pe < 250 else None,
        "pb": pb,
        "roce_pct": round(roce, 1) if roce is not None else None,
        "roe_pct": round(roe, 1) if roe is not None else None,
        "sales_fy24": round(sales_fy24, 0) if sales_fy24 else None,
        "sales_fy25": round(sales_fy25, 0) if sales_fy25 else None,
        "sales_fy26": round(sales_fy26, 0) if sales_fy26 else None,
        "sales_ttm": round(sales_ttm, 0) if sales_ttm else None,
        "rev_latest_cr": round(rev_latest, 0),
        "rev_yoy_pct": rev_yoy,
        "opm_fy24": opm_fy24,
        "opm_fy25": opm_fy25,
        "opm_fy26": opm_latest,
        "pat_fy26": round(pat_fy26, 0) if pat_fy26 is not None else None,
        "debtor_days_fy24": int(deb_fy24) if deb_fy24 is not None else None,
        "debtor_days_fy25": int(deb_fy25) if deb_fy25 is not None else None,
        "debtor_days_fy26": int(deb_fy26) if deb_fy26 is not None else None,
        "debtor_delta_2yr": int(deb_delta_2yr) if deb_delta_2yr is not None else None,
        "inventory_days_fy26": int(inv_fy26) if inv_fy26 is not None else None,
        "ccc_fy24": int(ccc_fy24) if ccc_fy24 is not None else None,
        "ccc_fy26": int(ccc_fy26) if ccc_fy26 is not None else None,
        "wc_days_fy26": int(wc_fy26) if wc_fy26 is not None else None,
        "url": url,
    }


def median(vals):
    s = sorted(v for v in vals if v is not None)
    if not s:
        return None
    n = len(s)
    return round(s[n // 2] if n % 2 == 1 else (s[n // 2 - 1] + s[n // 2]) / 2, 1)


def save_output(results):
    by_v = defaultdict(list)
    for r in results:
        by_v[r["vertical"]].append(r)

    vertical_summary = []
    for vname in [
        "Apparel & Textiles",
        "Food & Agro Processing",
        "Chemicals & Polymers",
        "Metals & Steel",
        "Infra & EPC Contractors",
        "NBFC Comps (Oxyzo)",
    ]:
        grp = by_v[vname]
        if not grp:
            continue
        vertical_summary.append(
            {
                "vertical": vname,
                "count": len(grp),
                "median_pe": median([r["pe"] for r in grp]),
                "median_pb": median([r["pb"] for r in grp]),
                "median_opm_fy26": median([r["opm_fy26"] for r in grp]),
                "median_roce": median([r["roce_pct"] for r in grp]),
                "median_debtor_fy24": median([r["debtor_days_fy24"] for r in grp]),
                "median_debtor_fy26": median([r["debtor_days_fy26"] for r in grp]),
                "median_ccc_fy26": median([r["ccc_fy26"] for r in grp]),
                "median_rev_yoy": median([r["rev_yoy_pct"] for r in grp]),
            }
        )

    out = {
        "meta": {
            "scraped_at": datetime.now().strftime("%B %d, %Y"),
            "company_count": len(results),
            "source": "Screener.in live public financial statements (FY24-FY26 & Dec 2026 market multiples)",
        },
        "vertical_summary": vertical_summary,
        "companies": results,
    }
    with open(OUT_PATH, "w", encoding="utf-8") as f:
        json.dump(out, f, indent=2)
    return vertical_summary


def main():
    results = []
    for i, (sym, vertical, desc) in enumerate(UNIVERSE, 1):
        rec = scrape_company(sym, vertical, desc)
        if rec:
            results.append(rec)
            print(
                f"  [{i:2d}/{len(UNIVERSE)}] ✓ {sym:10s} | {vertical:23s} | Rev ₹{rec['rev_latest_cr']:>6.0f} Cr | "
                f"OPM {str(rec['opm_fy26']):>4s}% | P/E {str(rec['pe']):>5s} | "
                f"Debtor {str(rec['debtor_days_fy24']):>3s}->{str(rec['debtor_days_fy26']):>3s}d",
                flush=True,
            )
            save_output(results)
        else:
            print(f"  [{i:2d}/{len(UNIVERSE)}] ✗ {sym:10s} skipped", flush=True)
        time.sleep(3.8)

    vs_list = save_output(results)
    print(f"\nScraped {len(results)} live companies from Screener.in -> {OUT_PATH}", flush=True)
    for vs in vs_list:
        print(
            f"  {vs['vertical']:24s} (n={vs['count']:2d}) | Med P/E: {str(vs['median_pe']):>5s}x | "
            f"Med P/B: {str(vs['median_pb']):>4s}x | OPM: {str(vs['median_opm_fy26']):>4s}% | "
            f"Debtor: {str(vs['median_debtor_fy24']):>4s} -> {str(vs['median_debtor_fy26']):>4s}d | CCC: {str(vs['median_ccc_fy26']):>5s}d",
            flush=True,
        )


if __name__ == "__main__":
    main()
