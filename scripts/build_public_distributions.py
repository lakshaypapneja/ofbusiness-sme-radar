#!/usr/bin/env python3
"""
Builds anonymized, distribution-only data/sme_distributions.json from data/sme_radar.json.
Strips ALL individual company names, codes, and rationale URLs so the public dashboard
and public repository never name individual stressed SMEs alongside any private lending book.
"""

import json
from collections import Counter, defaultdict
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DATA_DIR = ROOT / "data"


def median(vals):
    s = sorted(v for v in vals if v is not None)
    if not s:
        return None
    n = len(s)
    return round(s[n // 2] if n % 2 == 1 else (s[n // 2 - 1] + s[n // 2]) / 2, 1)


def facility_band(fac):
    if fac is None:
        return "Not Disclosed"
    if fac < 25:
        return "< ₹25 Cr"
    if fac < 100:
        return "₹25–100 Cr"
    if fac < 500:
        return "₹100–500 Cr"
    return "> ₹500 Cr"


def rev_band(rev):
    if rev is None:
        return "Not Disclosed"
    if rev < 50:
        return "< ₹50 Cr"
    if rev < 200:
        return "₹50–200 Cr"
    if rev < 500:
        return "₹200–500 Cr"
    return "> ₹500 Cr"


def main():
    src = json.loads((DATA_DIR / "sme_radar.json").read_text(encoding="utf-8"))
    meta = src["meta"]
    tape = src["macro_tape"]
    sw = src["stress_watchlist"]
    ap = src["all_parsed"]

    inc_count = tape["action_counts"].get("INC", 0)
    tape_count = meta["tape_count"]
    inc_pct = round((inc_count / tape_count) * 100, 1)

    # Anonymized records for dynamic cross-filtering (ZERO company names/codes/URLs)
    anon_stress = []
    for x in sw:
        anon_stress.append({
            "vertical": x["vertical"],
            "state": x["state"],
            "action": x["action"],
            "rating_bucket": x["rating_bucket"],
            "facility_band": facility_band(x.get("bank_facilities_cr")),
            "rev_band": rev_band(x.get("rev_cr")),
            "bank_facilities_cr": round(x.get("bank_facilities_cr") or 0, 1),
            "rev_cr": round(x.get("rev_cr") or 0, 1),
            "pat_margin_pct": x.get("pat_margin_pct"),
            "debt_equity": x.get("debt_equity"),
            "stress_tags": x.get("stress_tags") or [],
        })

    def agg_group(records, key_fn, ordered_keys=None):
        buckets = defaultdict(list)
        for r in records:
            buckets[key_fn(r)].append(r)
        keys = ordered_keys if ordered_keys else sorted(buckets.keys(), key=lambda k: (-len(buckets[k]), -sum(x["bank_facilities_cr"] for x in buckets[k])))
        rows = []
        for k in keys:
            grp = buckets.get(k, [])
            if not grp and not ordered_keys:
                continue
            rows.append({
                "label": k,
                "count": len(grp),
                "pct": round((len(grp) / len(records)) * 100, 1) if records else 0.0,
                "default": sum(1 for x in grp if x["action"] == "Default"),
                "downgraded": sum(1 for x in grp if x["action"] == "Downgraded"),
                "negative_outlook": sum(1 for x in grp if x["action"] == "Negative Outlook"),
                "total_debt_cr": round(sum(x["bank_facilities_cr"] for x in grp), 1),
                "median_rev_cr": median([x["rev_cr"] for x in grp]),
                "median_pat_margin_pct": median([x["pat_margin_pct"] for x in grp]),
                "median_de": median([x["debt_equity"] for x in grp]),
            })
        return rows

    driver_counter = Counter()
    for r in anon_stress:
        for t in r["stress_tags"]:
            driver_counter[t] += 1

    by_driver = [
        {"driver": d, "count": c, "pct": round((c / len(anon_stress)) * 100, 1)}
        for d, c in driver_counter.most_common()
    ]

    out = {
        "meta": {
            "scraped_at": meta["scraped_at"],
            "tape_count": tape_count,
            "date_from": meta["date_from"],
            "date_to": meta["date_to"],
            "inc_count": inc_count,
            "inc_pct": inc_pct,
            "deep_parsed_count": len(ap),
            "stressed_count": len(sw),
            "non_stressed_deep_parsed": len(ap) - len(sw),
            "total_stressed_debt_cr": round(sum(r["bank_facilities_cr"] for r in anon_stress), 1),
            "deep_parsed_definition": (
                "From the 3,500-action CRISIL listing tape (Nov 4 – Dec 17, 2026), we downloaded and parsed the full HTML "
                "rating rationale documents for 65 non-financial operating companies (extracting structured Key Financial Indicators, "
                "rated bank facilities, debt/equity, working-capital days, and stress drivers). All stress distributions rest on "
                "those 65 deep-parsed rationales: 58 stressed (38 Downgraded, 19 Negative Outlook, 1 Default) plus 7 non-stressed."
            ),
            "privacy_note": (
                "CRISIL's rating actions reflect the broader Indian SME market and are NOT Oxyzo's private borrower book, "
                "which is not disclosed at borrower level. All individual SME names are omitted; only aggregate distributions are published."
            ),
            "source_url": "https://www.crisilratings.com/en/home/our-business/ratings/rating-rationale.html",
        },
        "macro_tape": tape,
        "distributions": {
            "by_vertical": agg_group(anon_stress, lambda r: r["vertical"]),
            "by_facility_band": agg_group(anon_stress, lambda r: r["facility_band"], ["< ₹25 Cr", "₹25–100 Cr", "₹100–500 Cr", "> ₹500 Cr"]),
            "by_revenue_band": agg_group(anon_stress, lambda r: r["rev_band"], ["< ₹50 Cr", "₹50–200 Cr", "₹200–500 Cr", "> ₹500 Cr"]),
            "by_rating_bucket": agg_group(anon_stress, lambda r: r["rating_bucket"], ["BBB", "BB", "B / C", "D (Default)", "Other"]),
            "by_state": agg_group([r for r in anon_stress if r["state"] != "Pan-India / Unspecified"], lambda r: r["state"]),
            "by_driver": by_driver,
        },
        "anonymized_stress_records": anon_stress,
    }

    out_path = DATA_DIR / "sme_distributions.json"
    out_path.write_text(json.dumps(out, indent=2), encoding="utf-8")
    print(f"Wrote anonymized {out_path} ({len(anon_stress)} anonymized stress records, ZERO company names)")


if __name__ == "__main__":
    main()
