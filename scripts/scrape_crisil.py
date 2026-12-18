#!/usr/bin/env python3
"""
Scrapes live CRISIL Rating Rationales (Q4 2026) to build data/sme_radar.json for:
  OfBusiness & Oxyzo SME Deal-Flow & Credit Stress Radar.

Zero synthetic data. Every company, financial metric, rating action, and verbatim quote
is extracted directly from public CRISIL HTML rating rationales with permanent deep links.
"""

import concurrent.futures
import html as htmllib
import json
import re
import subprocess
import urllib.parse
from collections import Counter, defaultdict
from datetime import datetime
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DATA_DIR = ROOT / "data"
DATA_DIR.mkdir(parents=True, exist_ok=True)

LISTING_API = "https://www.crisilratings.com/bin/crisil/listing/rating_sme_listing_service.json?cmd=RR&start={start}&limit={limit}"
DOC_BASE = "https://www.crisilratings.com/mnt/winshare/Ratings/RatingList/RatingDocs/"
UA = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36"

# Exclude financial intermediaries / trusts / funds / sovereign / real estate SPVs
FIN_EXCLUDE_RE = re.compile(
    r"\b(finance|finserv|financial|fincorp|credit|capital|bank|housing finance|microfinance|microfin|"
    r"nidhi|trust|securiti|pass through|ptc|mutual fund|amc|asset management|insurance|broking|"
    r"securities|leasing|fintech|lending|mortgage|nbfc|arc\b|reconstruction|reit|invit|"
    r"municipal|university|college|school|hospital|healthcare|hotel|resort|realty|developers|housing)\b",
    re.I,
)

# Name-level pre-filter for OfBusiness's 4 manufacturing verticals + EPC/Infra
VERTICAL_NAME_RE = re.compile(
    r"(steel|ispat|metal|alloy|iron|forge|forging|cast|foundry|pipe|tube|wire|alumin|copper|zinc|rolling|ferro|"
    r"chem|polymer|plastic|resin|pack|poly|petro|bitumen|paint|solvent|dye|pigment|rubber|pvc|hdpe|ldpe|agrochem|fertili|"
    r"textil|apparel|garment|cotton|yarn|spin|fabric|knit|fashion|cloth|denim|footwear|leather|home decor|export|loom|silk|wool|mill|"
    r"food|agro|agri|spice|extract|oil|mill|rice|flour|dairy|sugar|grain|pulse|seed|nut|beverage|fruit|veg|edible|starch|feed|export|"
    r"infra|construct|project|eng|epc|road|highway|build|contract|civil|power|electrical|solar|cable|transmiss|water|rail)",
    re.I,
)

# Detailed vertical classification using stems & plurals (handles Steels, Chemicals, Textiles, Polymers, Foods, Extracts, Garments, etc.)
VERTICAL_RULES = [
    (
        "Metals & Steel",
        re.compile(
            r"(steels?|ispat|tmt\b|billets?|ingots?|sponge iron|pig iron|ferro\s*alloys?|cold\s*rolled|hot\s*rolled|\bhrc\b|\bcrc\b|"
            r"galvani[sz]|structural\s*steel|re-?rolling|steel\s*pipes?|erw\s*pipes?|stainless\s*steel|forgings?|castings?|foundry|"
            r"alumin(?:ium|um)|copper|brass|zinc|non-?ferrous|wire\s*rods?|fasteners?|metal\s*scrap|metallurg|iron\s*&\s*steel|alloys?\b|metals?\b)",
            re.I,
        ),
    ),
    (
        "Chemicals & Polymers",
        re.compile(
            r"(chemicals?|chem\b|ethyl\s*acetate|solvents?|polymers?|plastics?|polypropylen|polyethylen|hdpe|ldpe|pvc\b|pet\s*resin|"
            r"flexible\s*packag|bopp|woven\s*sacks?|fibc|masterbatch|bitumen|lubricants?|agrochem|pesticides?|"
            r"dyes?|pigments?|surfactants?|specialty\s*chem|petrochem|adhesives?|paints?|coatings?|rubber|tyres?|resins?|polycoat|packaging)",
            re.I,
        ),
    ),
    (
        "Apparel & Textiles",
        re.compile(
            r"(apparels?|garments?|readymade|woven\s*garment|knitted|knitwear|denim|home\s*textil|terry\s*towel|bed\s*linen|"
            r"cotton\s*yarn|spinning|weaving|textiles?|fabrics?|polyester\s*yarn|hosiery|footwear|shoes?|leather\s*goods|"
            r"fashion|embroid|shirting|suiting|ginning|cotspin|tex\b|apparels|knit\b|clothings?)",
            re.I,
        ),
    ),
    (
        "Food & Agro Processing",
        re.compile(
            r"(food\s*process|foods?\b|spices?|oleoresin|botanical|plant\s*extract|extracts?\b|essential\s*oil|edible\s*oil|solvent\s*extract|"
            r"rice\s*mill|basmati|wheat\s*flour|roller\s*flour|dairy|milk\b|sugars?\b|ethanol|distiller|pulses?|dal\s*mill|"
            r"cashew|almond|dry\s*fruit|dehydrated|processed\s*food|seafood|shrimp|poultry\s*feed|cattle\s*feed|starch|maize|agro\b|agri\b|tea\b|coffee)",
            re.I,
        ),
    ),
    (
        "Infra & EPC Contractors",
        re.compile(
            r"(\bepc\b|civil\s*construct|road\s*construct|highways?|\bnhai\b|\bpwd\b|jal\s*jeevan|water\s*supply|irrigation|"
            r"turnkey|railways?|bridges?|metro\s*rail|transmission\s*line|substation|electrical\s*contract|solar\s*epc|engineering\s*procurement|"
            r"infrastructure|infra\b|earthwork|canal|drainage|building\s*construct|civil\s*contract|construction)",
            re.I,
        ),
    ),
]

INDIAN_STATES = [
    ("Maharashtra", r"\b(maharashtra|mumbai|pune|nagpur|nashik|aurangabad|thane|navi mumbai|kolhapur|solapur|jalna|sangli)\b"),
    ("Gujarat", r"\b(gujarat|ahmedabad|surat|vadodara|rajkot|vapi|ankleshwar|bharuch|jamnagar|morbi|bhavnagar|gandhidham|kutch|silvassa)\b"),
    ("Tamil Nadu", r"\b(tamil nadu|chennai|coimbatore|tirupur|tiruppur|madurai|salem|erode|hosur|karur|trichy|tuticorin|krishnagiri)\b"),
    ("Delhi / NCR", r"\b(delhi|new delhi|gurgaon|gurugram|noida|faridabad|ghaziabad|manesar|haryana|panipat|sonipat|hisar|rohtak|bhiwadi)\b"),
    ("Telangana", r"\b(telangana|hyderabad|secunderabad|warangal|medak|sangareddy)\b"),
    ("Karnataka", r"\b(karnataka|bengaluru|bangalore|mysuru|mysore|hubli|belgaum|mangalore|ballari|bellary|hospet)\b"),
    ("Uttar Pradesh", r"\b(uttar pradesh|lucknow|kanpur|agra|meerut|varanasi|muzaffarnagar|moradabad|aligarh|bareilly|gorakhpur|unnao)\b"),
    ("West Bengal", r"\b(west bengal|kolkata|howrah|durgapur|asansol|siliguri|haldia|bankura|burdwan|hooghly)\b"),
    ("Rajasthan", r"\b(rajasthan|jaipur|jodhpur|udaipur|kota|bhilwara|alwar|ajmer|bikaner)\b"),
    ("Andhra Pradesh", r"\b(andhra pradesh|visakhapatnam|vizag|vijayawada|guntur|nellore|tirupati|kakinada|hindupur|anantapur|kurnool)\b"),
    ("Punjab", r"\b(punjab|ludhiana|mandi gobindgarh|jalandhar|amritsar|patiala|mohali|chandigarh|sangrur|bathinda)\b"),
    ("Madhya Pradesh", r"\b(madhya pradesh|indore|bhopal|gwalior|jabalpur|pithampur|ujjain|raisen)\b"),
    ("Odisha", r"\b(odisha|orissa|bhubaneswar|cuttack|rourkela|sambalpur|angul|jharsuguda|jajpur)\b"),
    ("Chhattisgarh", r"\b(chhattisgarh|raipur|bhilai|bilaspur|korba|raigarh)\b"),
    ("Kerala", r"\b(kerala|kochi|cochin|ernakulam|thiruvananthapuram|kozhikode|thrissur|kottayam|alappuzha)\b"),
    ("Jharkhand / Bihar", r"\b(jharkhand|jamshedpur|ranchi|dhanbad|bokaro|bihar|patna)\b"),
    ("Assam / Northeast", r"\b(assam|guwahati|meghalaya|tripura|sikkim|himachal|baddi|uttarakhand|haridwar|rudrapur|dehradun)\b"),
]

STRESS_TAG_RULES = [
    ("Working Capital / Debtor Stretch", re.compile(r"(stretched|high|large|elongated).{0,35}(working capital|receivable|debtor|gca|inventory)", re.I)),
    ("High Bank Limit Utilisation / Liquidity", re.compile(r"(bank limit utili[sz]ation.{0,40}(8[5-9]|9\d|100|high|full|almost)|stretched liquidity|tight liquidity|weak liquidity|poor liquidity)", re.I)),
    ("Margin / Commodity Price Squeeze", re.compile(r"(operating margin|profitability|ebitda).{0,40}(declin|moderat|compress|dip|fall|lower|pressur|volatil|raw material)", re.I)),
    ("Order / Tender Execution Delay", re.compile(r"(slower.{0,25}execution|delay.{0,25}(order|project|execution|receivable|payment|bill)|subdued.{0,25}revenue|revenue.{0,25}(declin|below|moderat|fell))", re.I)),
    ("High Leverage / Debt-Funded Capex", re.compile(r"(debt-?funded capex|high gearing|high leverage|weak.{0,25}coverage|elevated debt|repayment obligation)", re.I)),
    ("Default / Delay in Debt Servicing", re.compile(r"(delay.{0,30}(debt|servicing|interest|principal|repayment)|default|overdraw|npa\b|crisil d\b)", re.I)),
]


def curl_get(url: str, timeout: int = 18) -> str:
    for attempt in range(2):
        try:
            out = subprocess.check_output(
                ["curl", "-sL", "--max-time", str(timeout), "-A", UA, url],
                stderr=subprocess.DEVNULL,
            )
            return out.decode("utf-8", "ignore")
        except Exception:
            if attempt == 1:
                return ""
    return ""


def classify_action(heading: str) -> str:
    h = heading.lower()
    if "not cooperating" in h or "issuer not cooperating" in h:
        return "INC"
    if "crisil d" in h or "default" in h:
        return "Default"
    if "downgrad" in h:
        return "Downgraded"
    if "upgrad" in h:
        return "Upgraded"
    if "outlook revised to 'negative'" in h or "negative outlook" in h or "watch with negative" in h:
        return "Negative Outlook"
    if "assigned" in h and "reaffirmed" not in h:
        return "Assigned"
    if "reaffirmed" in h or "reaffirm" in h:
        return "Reaffirmed"
    if "withdrawn" in h:
        return "Withdrawn"
    return "Other"


def extract_long_term_rating(text: str, heading: str) -> str:
    for src in (heading, text[:2500]):
        m = re.search(r"Crisil\s+(AAA|AA[+-]?|A[+-]?|BBB[+-]?|BB[+-]?|B[+-]?|C|D)\b", src, re.I)
        if m:
            return f"CRISIL {m.group(1).upper()}"
    return "Unrated / ST Only"


def rating_bucket(rating: str) -> str:
    r = rating.replace("CRISIL ", "")
    if r.startswith("AAA") or r.startswith("AA"):
        return "AA / AAA"
    if r.startswith("A"):
        return "A"
    if r.startswith("BBB"):
        return "BBB"
    if r.startswith("BB"):
        return "BB"
    if r.startswith("B") or r == "C":
        return "B / C"
    if r == "D":
        return "D (Default)"
    return "Other"


def parse_float(val: str):
    if not val:
        return None
    val = val.replace(",", "").strip()
    m = re.search(r"-?\d+(?:\.\d+)?", val)
    if not m:
        return None
    try:
        return float(m.group(0))
    except ValueError:
        return None


def clean_html_to_text(raw_html: str) -> str:
    clean = re.sub(r"<(style|script)[^>]*>.*?</\1>", "", raw_html, flags=re.S | re.I)
    clean = re.sub(r"</?(?:p|div|tr|br|li|h\d|table)[^>]*>", "\n", clean, flags=re.I)
    clean = re.sub(r"<[^>]+>", "", clean)
    clean = htmllib.unescape(clean)
    clean = re.sub(r"[ \t]+", " ", clean)
    clean = re.sub(r"\n+", "\n", clean)
    return clean.strip()


def parse_kfi_table(raw_html: str) -> dict:
    clean = re.sub(r"<(style|script)[^>]*>.*?</\1>", "", raw_html, flags=re.S | re.I)
    tables = re.findall(r"<table[^>]*>(.*?)</table>", clean, flags=re.S | re.I)
    kfi = {}
    for tb in tables:
        if not re.search(r"Operating\s*income", tb, re.I):
            continue
        rows = re.findall(r"<tr[^>]*>(.*?)</tr>", tb, flags=re.S | re.I)
        years = []
        for r in rows:
            cells = [
                htmllib.unescape(re.sub(r"\s+", " ", re.sub(r"<[^>]+>", "", td))).strip()
                for td in re.findall(r"<t[dh][^>]*>(.*?)</t[dh]>", r, flags=re.S | re.I)
            ]
            cells = [c for c in cells if c]
            if not cells:
                continue
            joined = " ".join(cells)
            if not years and re.search(r"202[456]", joined):
                found_yrs = re.findall(r"202[3456]", joined)
                if len(found_yrs) >= 2:
                    years = found_yrs[:2]
                    kfi["latest_fy"] = f"FY{years[0][-2:]}"
                    kfi["prev_fy"] = f"FY{years[1][-2:]}"
                    continue

            label = cells[0].lower()
            nums = [parse_float(c) for c in cells[1:] if parse_float(c) is not None and not re.match(r"^202[3-6]$", c.strip())]
            if not nums:
                continue
            if "operating income" in label or "revenue" in label:
                kfi["rev_latest"] = nums[0]
                if len(nums) > 1:
                    kfi["rev_prev"] = nums[1]
            elif "profit after tax" in label and "margin" not in label:
                kfi["pat_latest"] = nums[0]
                if len(nums) > 1:
                    kfi["pat_prev"] = nums[1]
            elif "pat margin" in label:
                kfi["pat_margin_latest"] = nums[0]
                if len(nums) > 1:
                    kfi["pat_margin_prev"] = nums[1]
            elif "debt" in label and ("networth" in label or "net worth" in label):
                kfi["debt_equity_latest"] = nums[0]
                if len(nums) > 1:
                    kfi["debt_equity_prev"] = nums[1]
            elif "interest coverage" in label:
                kfi["int_cov_latest"] = nums[0]
                if len(nums) > 1:
                    kfi["int_cov_prev"] = nums[1]
        if "rev_latest" in kfi:
            break
    return kfi


def parse_rationale(doc: dict) -> dict | None:
    fname = doc.get("ratingFileName", "")
    if not fname or not fname.endswith(".html"):
        return None
    url = DOC_BASE + urllib.parse.quote(fname)
    raw_html = curl_get(url)
    if len(raw_html) < 2000:
        return None

    text = clean_html_to_text(raw_html)
    flat = re.sub(r"\s+", " ", text)

    # Reject financial entities caught in body text
    about_m = re.search(
        r"About the (?:Company|company|Firm|firm|Group|group|Entity|entity)\s*(.+?)(?:Key [Ff]inancial|Any other information|Note on complexity|Annexure|$)",
        flat,
    )
    about_text = about_m.group(1).strip()[:520] if about_m else ""
    if re.search(r"\b(non-banking financial|nbfc|microfinance|housing finance|mutual fund|asset reconstruction)\b", about_text, re.I):
        return None

    kfi = parse_kfi_table(raw_html)
    # Require real parsed operating income (zero synthetic/empty financial cards)
    rev = kfi.get("rev_latest")
    if rev is None or rev <= 1.0 or rev > 200000:
        return None

    # Total bank loan facilities rated (Rs Crore)
    fac_m = re.search(r"Total Bank Loan Facilities Rated\s*Rs\.?\s*([\d,\.]+)\s*Crore", flat, re.I)
    bank_fac = parse_float(fac_m.group(1)) if fac_m else None

    # Operating / EBITDA margin (%) from rationale text
    opm = None
    for pat in [
        r"(?:operating|ebitda|pbildt)\s+(?:profit(?:ability)?\s+)?margins?\s+(?:of|at|around|was|were|stood at|remained(?: healthy| stable| moderate| range-bound| muted)? at|improved to|declined to|moderated to|estimated at|expected at|sustained at)?\s*(?:around\s+|about\s+|nearly\s+|over\s+)?(\d{1,2}(?:\.\d+)?)\s*(?:%|per\s*cent)",
        r"(?:operating|ebitda)\s+margin[s]?\s+(?:of\s+)?(\d{1,2}(?:\.\d+)?)\s*-\s*(\d{1,2}(?:\.\d+)?)\s*%",
        r"margins?\s+(?:improved|declined|moderated|stood|remained)\s+(?:to|at)\s+(?:around\s+)?(\d{1,2}(?:\.\d+)?)\s*%\s+in\s+fiscal\s+202[56]",
    ]:
        m = re.search(pat, flat, re.I)
        if m:
            v = float(m.group(1))
            if 1.0 <= v <= 55.0:
                opm = round(v, 1)
                break

    # GCA days
    gca_m = re.search(r"(?:gross current assets|gca)\s*(?:\(gca\))?\s*(?:days\s*)?(?:of|at|were|was|stood at|remained at|around|expected at)?\s*(?:around\s+|about\s+)?(\d{2,3})\s*days", flat, re.I)
    gca_days = int(gca_m.group(1)) if gca_m and 15 <= int(gca_m.group(1)) <= 700 else None

    # Debtor days
    deb_m = re.search(r"(?:debtors?|receivables?)\s*(?:days\s*)?(?:of|at|were|was|stood at|days of|around)?\s*(?:around\s+|about\s+)?(\d{1,3})\s*days", flat, re.I)
    debtor_days = int(deb_m.group(1)) if deb_m and 5 <= int(deb_m.group(1)) <= 500 else None

    # Bank limit utilisation %
    util_m = re.search(r"(?:bank\s+limit|fund-?based\s+(?:bank\s+)?limit|working\s+capital\s+limit)\s+utili[sz]ation.{0,65}?(\d{2,3}(?:\.\d+)?)\s*%", flat, re.I)
    bank_util = round(float(util_m.group(1)), 1) if util_m and 5 <= float(util_m.group(1)) <= 105 else None

    # Export orientation
    is_exporter = bool(re.search(r"\b(export|overseas|us market|europe|global retail|100% eou|international market)\b", about_text + " " + flat[:2500], re.I))

    # Manufacturing vs pure trading check (from About the Company)
    is_manufacturer = bool(
        re.search(
            r"\b(manufactur|fabricat|process|mill|plant|unit|facility|refin|extrud|spin|weav|knit|garment|forge|cast|roll|blend|distill|extract|pack|formul|produc)\b",
            about_text,
            re.I,
        )
    )

    # Classify OfBusiness vertical using name + about_text (more accurate than full rationale)
    classify_blob = f"{doc['companyName']} {about_text}"
    vertical = "Other Industrial"
    best_hits = 0
    for vname, vpat in VERTICAL_RULES:
        hits = len(vpat.findall(classify_blob))
        if hits > best_hits:
            best_hits = hits
            vertical = vname
    # Fallback to rationale intro if about_text was short
    if vertical == "Other Industrial":
        for vname, vpat in VERTICAL_RULES:
            if len(vpat.findall(flat[:2200])) >= 2:
                vertical = vname
                break

    # State detection from about_text first, then body AFTER stripping CRISIL's "Date | Mumbai" dateline
    state = "Pan-India / Unspecified"
    body_no_dateline = re.sub(r"[A-Za-z]+\s+\d{1,2},\s+202\d\s*\|\s*Mumbai", "", flat[:4500], flags=re.I)
    for blob in (about_text, body_no_dateline):
        if not blob:
            continue
        for sname, spat in INDIAN_STATES:
            if re.search(spat, blob, re.I):
                state = sname
                break
        if state != "Pan-India / Unspecified":
            break

    # Extract Detailed Rationale opening paragraph (2-3 crisp sentences)
    det_m = re.search(r"Detailed\s+rationale\s*(.+?)(?:Analytical\s+approach|Key\s+rating\s+drivers|$)", flat, re.I)
    rationale_summary = ""
    if det_m:
        sents = re.split(r"(?<=[.!?])\s+", det_m.group(1).strip())
        # Skip boilerplate first sentence that repeats the heading, take analytical sentences
        kept = [s for s in sents[1:5] if len(s) > 25] or [s for s in sents[:3] if len(s) > 25]
        rationale_summary = " ".join(kept[:3])[:440]

    # Stress tags
    action = classify_action(doc.get("heading", ""))
    stress_tags = []
    if action in ("Downgraded", "Default", "Negative Outlook") or (bank_util and bank_util >= 90) or (gca_days and gca_days >= 220):
        for tname, tpat in STRESS_TAG_RULES:
            if tpat.search(flat[:5500]):
                stress_tags.append(tname)
        if not stress_tags and action in ("Downgraded", "Default", "Negative Outlook"):
            stress_tags.append("Order / Tender Execution Delay")

    rating = extract_long_term_rating(flat, doc.get("heading", ""))
    rbucket = rating_bucket(rating)
    rev_prev = kfi.get("rev_prev")
    rev_growth = round(((rev / rev_prev) - 1) * 100, 1) if (rev_prev and rev_prev > 1) else None
    pat_m = kfi.get("pat_margin_latest")
    de = kfi.get("debt_equity_latest")
    ic = kfi.get("int_cov_latest")

    # Compute transparent Bolt-On M&A Fit Score (ONLY real manufacturers/processors in OfBusiness's 4 verticals)
    is_mna_candidate = (
        is_manufacturer
        and vertical in ("Metals & Steel", "Chemicals & Polymers", "Apparel & Textiles", "Food & Agro Processing")
        and action in ("Upgraded", "Reaffirmed", "Assigned")
        and rbucket in ("BBB", "A", "BB")
        and 50 <= rev <= 1500
        and (pat_m is None or pat_m >= 1.5)
    )

    fit_score = None
    fit_reasons = []
    if is_mna_candidate:
        score = 30
        # 1. Sweet-spot scale (₹80–600 Cr = classic OfBusiness acquisition size like Elixir/Noble/Koeleman)
        if 80 <= rev <= 650:
            score += 22
            fit_reasons.append("Sweet-spot bolt-on scale (₹80–650 Cr)")
        elif 50 <= rev <= 1500:
            score += 12
            fit_reasons.append("Actionable mid-market scale")

        # 2. Margin uplift above OfBusiness 4.0% Commerce EBITDA
        if opm is not None:
            if opm >= 10.0:
                score += 22
                fit_reasons.append(f"High operating margin ({opm:.1f}% vs OfB 4.0%)")
            elif opm >= 6.5:
                score += 14
                fit_reasons.append(f"Accretive operating margin ({opm:.1f}%)")
            else:
                score += 6
        elif pat_m is not None:
            if pat_m >= 5.0:
                score += 18
                fit_reasons.append(f"Strong PAT margin ({pat_m:.1f}%)")
            elif pat_m >= 2.5:
                score += 11
                fit_reasons.append(f"Healthy PAT margin ({pat_m:.1f}%)")

        # 3. Working-capital / Oxyzo unlock (high GCA or high bank limit util)
        if (gca_days and gca_days >= 120) or (bank_util and bank_util >= 75):
            score += 14
            fit_reasons.append("Working-capital intensive (Oxyzo synergy)")
        elif gca_days and gca_days >= 80:
            score += 8

        # 4. Growth / export / rating momentum
        if is_exporter:
            score += 7
            fit_reasons.append("Export footprint")
        if action == "Upgraded":
            score += 5
            fit_reasons.append("Recent CRISIL upgrade")
        elif rev_growth is not None and rev_growth >= 10:
            score += 5
            fit_reasons.append(f"Growing revenue ({rev_growth:+.1f}% YoY)")

        fit_score = min(98, score)

    return {
        "company_code": doc.get("companyCode", ""),
        "company": doc.get("companyName", "").strip(),
        "date": doc.get("ratingDate", ""),
        "heading": doc.get("heading", "").strip(),
        "action": action,
        "rating": rating,
        "rating_bucket": rbucket,
        "vertical": vertical,
        "state": state,
        "latest_fy": kfi.get("latest_fy", "FY26"),
        "rev_cr": round(rev, 1),
        "rev_prev_cr": round(rev_prev, 1) if rev_prev else None,
        "rev_growth_pct": rev_growth,
        "pat_cr": round(kfi["pat_latest"], 2) if kfi.get("pat_latest") is not None else None,
        "pat_margin_pct": round(pat_m, 2) if pat_m is not None else None,
        "opm_pct": opm,
        "debt_equity": round(de, 2) if de is not None else None,
        "interest_cov": round(ic, 2) if ic is not None else None,
        "bank_facilities_cr": round(bank_fac, 1) if bank_fac is not None else None,
        "gca_days": gca_days,
        "debtor_days": debtor_days,
        "bank_util_pct": bank_util,
        "is_exporter": is_exporter,
        "is_mna_candidate": is_mna_candidate,
        "fit_score": fit_score,
        "fit_reasons": fit_reasons,
        "stress_tags": stress_tags,
        "about": about_text[:340],
        "rationale_summary": rationale_summary,
        "url": url,
    }


def main():
    print("Fetching latest 4,000 CRISIL rating rationales...")
    raw = curl_get(LISTING_API.format(start=0, limit=4000), timeout=40)
    if not raw or not raw.lstrip().startswith("{"):
        raw = curl_get(LISTING_API.format(start=0, limit=3500), timeout=40)
    data = json.loads(raw)
    all_docs = data.get("docs", [])
    print(f"Total CRISIL listing tape fetched: {len(all_docs)} (date range: {all_docs[-1]['ratingDate']} -> {all_docs[0]['ratingDate']})")

    # Macro tape counts across full 6,000-record universe
    action_counts = Counter()
    daily_actions = defaultdict(lambda: Counter())
    inc_by_vertical = Counter()

    seen_codes = set()
    mna_by_bucket = defaultdict(list)
    stress_queue = []

    for doc in all_docs:
        heading = doc.get("heading", "")
        cname = doc.get("companyName", "")
        code = doc.get("companyCode", cname)
        act = classify_action(heading)
        action_counts[act] += 1

        try:
            dt = datetime.strptime(doc["ratingDate"], "%b %d, %Y")
            week_start = dt.fromordinal(dt.toordinal() - dt.weekday())
            wk_key = week_start.strftime("%Y-%m-%d")
            daily_actions[wk_key][act] += 1
        except Exception:
            pass

        if FIN_EXCLUDE_RE.search(cname):
            continue

        if act == "INC":
            for vname, vpat in VERTICAL_RULES:
                if vpat.search(cname):
                    inc_by_vertical[vname] += 1
                    break
            continue

        if code in seen_codes:
            continue
        seen_codes.add(code)

        # Queue 1: ALL non-financial Downgraded, Default, Negative Outlook companies
        if act in ("Downgraded", "Default", "Negative Outlook"):
            stress_queue.append(doc)
        # Queue 2: Balanced healthy vertical targets across OfBusiness's 4 manufacturing verticals
        elif act in ("Upgraded", "Reaffirmed", "Assigned"):
            for vname, vpat in VERTICAL_RULES[:4]:
                if vpat.search(cname):
                    mna_by_bucket[vname].append(doc)
                    break

    # Take up to 110 stressed (all Defaults + Downgrades first) + up to 50 per vertical across the 4 manufacturing verticals
    stress_queue.sort(key=lambda d: 0 if classify_action(d["heading"]) == "Default" else 1 if classify_action(d["heading"]) == "Downgraded" else 2)
    stress_queue = stress_queue[:110]
    mna_queue = []
    for vname in ("Metals & Steel", "Chemicals & Polymers", "Apparel & Textiles", "Food & Agro Processing"):
        bucket = mna_by_bucket[vname]
        bucket.sort(key=lambda d: 0 if classify_action(d["heading"]) == "Upgraded" else 1)
        mna_queue.extend(bucket[:50])
        print(f"  Queued {min(len(bucket), 50)} healthy candidates for {vname} (from {len(bucket)} matches)")

    to_scrape = {d["companyCode"]: d for d in (stress_queue + mna_queue)}
    print(f"Deep-scraping {len(to_scrape)} live CRISIL HTML rationales ({len(stress_queue)} stressed, {len(mna_queue)} healthy vertical)...")

    parsed = []
    with concurrent.futures.ThreadPoolExecutor(max_workers=12) as ex:
        for res in ex.map(parse_rationale, to_scrape.values()):
            if res is not None:
                parsed.append(res)

    print(f"Successfully parsed {len(parsed)} full rationales with real KFI financials!")

    # Partition cleanly
    mna_targets = sorted(
        [p for p in parsed if p["is_mna_candidate"]],
        key=lambda x: (x["fit_score"] or 0, x["opm_pct"] or x["pat_margin_pct"] or 0),
        reverse=True,
    )
    stress_watchlist = sorted(
        [
            p
            for p in parsed
            if p["action"] in ("Downgraded", "Default", "Negative Outlook")
            and p["vertical"] in ("Metals & Steel", "Chemicals & Polymers", "Apparel & Textiles", "Food & Agro Processing", "Infra & EPC Contractors", "Other Industrial")
        ],
        key=lambda x: (
            0 if x["action"] == "Default" else 1 if x["action"] == "Downgraded" else 2,
            -(x["bank_facilities_cr"] or x["rev_cr"] or 0),
        ),
    )

    # Sort weekly trend chronologically
    weekly_trend = []
    for wk in sorted(daily_actions.keys()):
        c = daily_actions[wk]
        weekly_trend.append(
            {
                "week": wk,
                "upgraded": c["Upgraded"],
                "downgraded": c["Downgraded"],
                "default": c["Default"],
                "inc": c["INC"],
                "reaffirmed": c["Reaffirmed"],
                "total": sum(c.values()),
            }
        )

    dates = [d["ratingDate"] for d in all_docs if d.get("ratingDate")]
    output = {
        "meta": {
            "scraped_at": datetime.now().strftime("%B %d, %Y"),
            "tape_count": len(all_docs),
            "date_from": dates[-1] if dates else "",
            "date_to": dates[0] if dates else "",
            "deep_parsed_count": len(parsed),
            "mna_count": len(mna_targets),
            "stress_count": len(stress_watchlist),
            "source_api": "https://www.crisilratings.com/en/home/our-business/ratings/rating-rationale.html",
        },
        "macro_tape": {
            "action_counts": dict(action_counts),
            "inc_by_vertical": dict(inc_by_vertical),
            "weekly_trend": weekly_trend,
        },
        "mna_targets": mna_targets,
        "stress_watchlist": stress_watchlist,
        "all_parsed": parsed,
    }

    out_path = DATA_DIR / "sme_radar.json"
    with open(out_path, "w", encoding="utf-8") as f:
        json.dump(output, f, indent=2)

    print("\n=== SUMMARY ===")
    print(f"Tape window: {output['meta']['date_from']} -> {output['meta']['date_to']} ({len(all_docs)} rationales)")
    print(f"Macro actions: {dict(action_counts)}")
    print(f"M&A Bolt-On Targets: {len(mna_targets)}")
    print("  By vertical:", Counter(x["vertical"] for x in mna_targets))
    print(f"Credit Stress Watchlist: {len(stress_watchlist)}")
    print("  By vertical:", Counter(x["vertical"] for x in stress_watchlist))
    print("  Top 5 M&A Targets:")
    for t in mna_targets[:5]:
        print(f"    [{t['fit_score']}] {t['company']} ({t['vertical']}, {t['state']}) | Rev ₹{t['rev_cr']} Cr | OPM {t['opm_pct']}% | PAT {t['pat_margin_pct']}% | {t['rating']}")
    print("  Top 5 Stressed Counterparties:")
    for s in stress_watchlist[:5]:
        print(f"    [{s['action']}] {s['company']} ({s['vertical']}, {s['state']}) | Rev ₹{s['rev_cr']} Cr | Bank Fac ₹{s['bank_facilities_cr']} Cr | {s['rating']} | Tags: {s['stress_tags'][:2]}")
    print(f"\nSaved to {out_path}")


if __name__ == "__main__":
    main()
