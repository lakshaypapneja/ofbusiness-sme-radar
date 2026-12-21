/* India Rated Mid-Market & SME Working-Capital & Credit Surveillance Radar
   100% live-scraped Screener.in NSE/BSE-listed sector comparables (Dec 18, 2026)
   + CRISIL Q4 2026 tape (anonymized distributions only; zero unlisted company names). */

let DIST = null;
let SCREENER = null;
const CHARTS = {};

const fmtCr = (n) => {
  if (n === null || n === undefined || Number.isNaN(n)) return "—";
  return `₹${Math.round(n).toLocaleString("en-IN")} Cr`;
};

const esc = (str) =>
  String(str || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

const median = (arr) => {
  const s = arr.filter((v) => v !== null && v !== undefined && !Number.isNaN(v)).sort((a, b) => a - b);
  if (!s.length) return null;
  const m = Math.floor(s.length / 2);
  return Number((s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2).toFixed(1));
};

const VERTICAL_READ = {
  "Infra & EPC Contractors": "Complete listed peer set (6 of 6 on Screener.in): DSO 52.5d → 85.0d (+32.5d) as aggregate receivables grew 22% (₹7,760→9,455 Cr) on revenue down 14% (PNC exception: receivables fell 7%, revenue down 38%). CRISIL counts are a separate population.",
  "Apparel & Textiles": "Highest public P/E multiple (41.6x); stable receivable cycles across listed exporters.",
  "Food & Agro Processing": "105 of the 197 name-classified INC actions (1,701 unclassified) alongside long 171-day cash conversion cycles.",
  "Chemicals & Polymers": "High-margin specialty producers (13% OPM) trade at ~24.4x P/E with 67-day debtor cycles.",
  "Metals & Steel": "35 of the 197 name-classified INC actions & 10 stress-flagged operating firms (CRISIL); listed integrated mills trade at 25.6x P/E.",
  "NBFC Comps (Oxyzo)": "Public mid-market/SME lenders trade at 24.0x median P/E / 2.7x P/B — primary underwriting matters when ratings go stale.",
};

function renderTopMetrics() {
  const m = DIST.meta;
  const scSummary = SCREENER.vertical_summary;
  const epc = scSummary.find((v) => v.vertical === "Infra & EPC Contractors");
  const apparel = scSummary.find((v) => v.vertical === "Apparel & Textiles");
  const peSorted = [...scSummary].filter((v) => v.median_pe).sort((a, b) => b.median_pe - a.median_pe);
  const topPE = peSorted[0];
  const lowPE = peSorted[peSorted.length - 1];

  document.getElementById("badge-stress").textContent = `n=${m.stressed_count}`;
  document.getElementById("badge-comps").textContent = SCREENER.companies.length;
  document.getElementById("prov-date").textContent = `Scraped: ${m.scraped_at}`;
  document.getElementById("prov-summary").textContent =
    `${SCREENER.companies.length} NSE/BSE listed comps · ${m.tape_count.toLocaleString("en-IN")} CRISIL actions (${m.date_from} – ${m.date_to}) · ${m.stressed_count} operating firms from ${m.deep_parsed_count} stress-flagged rationales parsed`;

  // KPI #1: Listed EPC Debtor Days Stretch (Lead Finding — 6 of 6 complete listed peer set + receivables vs revenue!)
  if (epc) {
    document.getElementById("kpi-epc").textContent = `${epc.median_debtor_fy24}d → ${epc.median_debtor_fy26}d`;
    document.getElementById("kpi-epc-sub").textContent =
      `All ${epc.count} of ${epc.count} listed EPC peers (Screener.in) · Agg. receivables +22% (₹7,760→9,455 Cr) on rev −14% (PNC exc.: rec −7%)`;
  }

  // KPI #2: INC Stale Surveillance Share
  const incClassified = Object.values(DIST.macro_tape.inc_by_vertical || {}).reduce((a, b) => a + b, 0);
  document.getElementById("kpi-inc").textContent = `${m.inc_pct}%`;
  document.getElementById("kpi-inc-sub").textContent =
    `${m.inc_count.toLocaleString("en-IN")} of ${m.tape_count.toLocaleString("en-IN")} actions: issuer stopped cooperating; last rating stale (${incClassified} name-classified by vertical, ${(m.inc_count - incClassified).toLocaleString("en-IN")} unclassified)`;

  // KPI #3: Targeted Stress-Flagged Sample (never imply 58/65 is a distress rate!)
  document.getElementById("kpi-sample").textContent = `n = ${m.stressed_count}`;
  document.getElementById("kpi-sample-sub").textContent =
    `Operating firms from ${m.deep_parsed_count} stress-flagged rationales parsed (targeted filter, not a distress rate · ${fmtCr(m.total_stressed_debt_cr)} rated debt)`;

  // KPI #4: Live P/E Spread
  if (topPE && lowPE) {
    document.getElementById("kpi-multiple").textContent = `${topPE.median_pe}x vs ${lowPE.median_pe}x`;
    document.getElementById("kpi-multiple-sub").textContent =
      `${topPE.vertical.split(" ")[0]} vs ${lowPE.vertical.split(" ")[0]} live Dec ’26 median P/E (Screener.in)`;
  }

  document.getElementById("verdict-text").innerHTML = `
    <strong>Lead Signal — Working-Capital Stretch Meets Stale Credit Surveillance (Two Separate Public Populations):</strong>
    On <strong>Screener.in</strong>, <strong>all 6 of 6 tracked NSE/BSE-listed Indian Infra &amp; EPC peers (100% of the vertical’s listed peer set)</strong> stretched Debtor Days in FY26 (median <strong>${epc ? `${epc.median_debtor_fy24}d → ${epc.median_debtor_fy26}d` : "52.5d → 85.0d"}</strong>, <strong>+32.5 days</strong>). Even with 5 of 6 shrinking revenue (KNR by 39%, PNC by 38%, DBL by 25%; FY26 YoY median −13.4%), <strong>aggregate implied receivables rose 22% (₹7,760 Cr → ₹9,455 Cr) on revenue down 14%</strong> — with PNC the exception (receivables fell 7%, yet DSO rose as revenue fell faster).
    Separately, across <strong>${m.tape_count.toLocaleString("en-IN")} public CRISIL rating actions</strong> in India’s rated mid-market and SME universe (a distinct issuer population), <strong>${m.inc_count.toLocaleString("en-IN")} (${m.inc_pct}%)</strong> carry <em>Issuer Not Cooperating (INC)</em> tags — meaning the issuer stopped sharing financial updates for surveillance so the last published rating is stale.
  `;
}

function renderPulseTab() {
  // Chart 1 (Lead): Listed Sector Median Debtor Days (FY24 vs FY26)
  const nonNbfc = SCREENER.vertical_summary.filter((v) => !v.vertical.includes("NBFC"));
  if (CHARTS.pulseDebtor) CHARTS.pulseDebtor.destroy();
  CHARTS.pulseDebtor = new Chart(document.getElementById("pulseDebtorChart").getContext("2d"), {
    type: "bar",
    data: {
      labels: nonNbfc.map((v) => v.vertical.replace(" Processing", "").replace(" Contractors", "")),
      datasets: [
        { label: "FY24 Median Debtor Days", data: nonNbfc.map((v) => v.median_debtor_fy24), backgroundColor: "#94a3b8", borderRadius: 4 },
        { label: "FY26 Median Debtor Days", data: nonNbfc.map((v) => v.median_debtor_fy26), backgroundColor: "#b91c1c", borderRadius: 4 },
      ],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: { legend: { position: "top", labels: { boxWidth: 12, font: { size: 11 } } } },
      scales: {
        y: { beginAtZero: true, grid: { color: "#eceae3" }, ticks: { font: { family: "'JetBrains Mono', monospace", size: 11 }, callback: (v) => `${v}d` } },
        x: { grid: { display: false }, ticks: { font: { size: 11 } } },
      },
    },
  });

  // Chart 2: INC by Industrial Vertical (explicitly 197 of 1,898 name-classified; 1,701 unclassified)
  const incEntries = Object.entries(DIST.macro_tape.inc_by_vertical || {}).sort((a, b) => b[1] - a[1]);
  const incClassifiedTot = incEntries.reduce((a, e) => a + e[1], 0);
  if (CHARTS.incVert) CHARTS.incVert.destroy();
  CHARTS.incVert = new Chart(document.getElementById("incVerticalChart").getContext("2d"), {
    type: "bar",
    data: {
      labels: incEntries.map((e) => e[0]),
      datasets: [{ label: `Name-Classified INC (${incClassifiedTot} of ${DIST.meta.inc_count.toLocaleString("en-IN")})`, data: incEntries.map((e) => e[1]), backgroundColor: "#d97706", borderRadius: 4 }],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      indexAxis: "y",
      plugins: {
        legend: { display: false },
        tooltip: {
          callbacks: {
            label: (c) => `${c.raw} issuers (within ${incClassifiedTot} of ${DIST.meta.inc_count.toLocaleString("en-IN")} name-classified INC; ${(DIST.meta.inc_count - incClassifiedTot).toLocaleString("en-IN")} unclassified)`,
          },
        },
      },
      scales: {
        x: { beginAtZero: true, grid: { color: "#eceae3" }, ticks: { font: { family: "'JetBrains Mono', monospace", size: 11 } } },
        y: { grid: { display: false }, ticks: { font: { size: 11.5 } } },
      },
    },
  });

  // Vertical Benchmark Summary Table
  const incMap = DIST.macro_tape.inc_by_vertical || {};
  document.getElementById("pulse-vertical-tbody").innerHTML = SCREENER.vertical_summary
    .map((v) => {
      const debStr =
        v.median_debtor_fy24 !== null && v.median_debtor_fy26 !== null
          ? `${v.median_debtor_fy24}d → <strong>${v.median_debtor_fy26}d</strong>`
          : "N/A (NBFC)";
      const cccStr = v.median_ccc_fy26 !== null ? `${v.median_ccc_fy26}d` : "—";
      const peOrPb = v.vertical.includes("NBFC")
        ? `${v.median_pe ? v.median_pe + "x P/E" : "—"}<span class="co-sub mono">${v.median_pb ? v.median_pb + "x P/B" : ""}</span>`
        : `${v.median_pe ? v.median_pe + "x" : "—"}`;
      const incVal = incMap[v.vertical] !== undefined ? incMap[v.vertical] : "—";
      return `
        <tr>
          <td><span class="co-name">${esc(v.vertical)}</span></td>
          <td class="num mono">${v.count}</td>
          <td class="num mono pos">${v.median_opm_fy26 !== null ? v.median_opm_fy26 + "%" : "—"}</td>
          <td class="num mono">${peOrPb}</td>
          <td class="num mono">${debStr}</td>
          <td class="num mono">${cccStr}</td>
          <td class="num mono amber">${incVal}</td>
          <td style="font-size:12px; color:#475569;">${esc(VERTICAL_READ[v.vertical] || "")}</td>
        </tr>
      `;
    })
    .join("");

  // FIX 5: Weekly & Cumulative INC Share (%) instead of raw batch-publishing count spikes
  const wk = DIST.macro_tape.weekly_trend;
  let cumInc = 0;
  let cumTot = 0;
  const wkShare = [];
  const cumShare = [];
  wk.forEach((w) => {
    cumInc += w.inc;
    cumTot += w.total;
    wkShare.push(Number(((w.inc / w.total) * 100).toFixed(1)));
    cumShare.push(Number(((cumInc / cumTot) * 100).toFixed(1)));
  });

  if (CHARTS.weekly) CHARTS.weekly.destroy();
  CHARTS.weekly = new Chart(document.getElementById("weeklyTapeChart").getContext("2d"), {
    type: "bar",
    data: {
      labels: wk.map((w) => `Wk ${w.week.slice(5)}`),
      datasets: [
        {
          type: "bar",
          label: "Weekly INC Share (%)",
          data: wkShare,
          backgroundColor: "rgba(217, 119, 6, 0.35)",
          borderColor: "#d97706",
          borderWidth: 1.5,
          borderRadius: 4,
        },
        {
          type: "line",
          label: "Cumulative INC Share (%)",
          data: cumShare,
          borderColor: "#0f2942",
          backgroundColor: "#0f2942",
          borderWidth: 2.5,
          pointRadius: 3.5,
          tension: 0.2,
        },
      ],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: { position: "top", labels: { boxWidth: 12, font: { size: 11 } } },
        tooltip: {
          callbacks: {
            afterBody: (items) => {
              const w = wk[items[0].dataIndex];
              return `Batch volume: ${w.inc} INC of ${w.total} published actions (publication timing)`;
            },
          },
        },
      },
      scales: {
        y: {
          beginAtZero: true,
          max: 80,
          grid: { color: "#eceae3" },
          ticks: { font: { family: "'JetBrains Mono', monospace", size: 11 }, callback: (v) => `${v}%` },
        },
        x: { grid: { display: false }, ticks: { font: { family: "'JetBrains Mono', monospace", size: 10.5 } } },
      },
    },
  });

  // Full Q4 Tape Composition
  const acts = DIST.macro_tape.action_counts;
  const compLabels = ["INC (Stale Surveillance)", "Reaffirmed", "Assigned", "Upgraded", "Downgraded / Neg / Def", "Other / Withdrawn"];
  const compVals = [
    acts.INC || 0,
    acts.Reaffirmed || 0,
    acts.Assigned || 0,
    acts.Upgraded || 0,
    (acts.Downgraded || 0) + (acts["Negative Outlook"] || 0) + (acts.Default || 0),
    (acts.Other || 0) + (acts.Withdrawn || 0),
  ];
  const compColors = ["#d97706", "#1d4ed8", "#64748b", "#0f766e", "#b91c1c", "#cbd5e1"];

  if (CHARTS.comp) CHARTS.comp.destroy();
  CHARTS.comp = new Chart(document.getElementById("tapeCompositionChart").getContext("2d"), {
    type: "bar",
    data: {
      labels: compLabels,
      datasets: [{ data: compVals, backgroundColor: compColors, borderRadius: 4 }],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      indexAxis: "y",
      plugins: {
        legend: { display: false },
        tooltip: {
          callbacks: {
            label: (c) => `${c.raw.toLocaleString("en-IN")} actions (${((c.raw / DIST.meta.tape_count) * 100).toFixed(1)}%)`,
          },
        },
      },
      scales: {
        x: { beginAtZero: true, grid: { color: "#eceae3" }, ticks: { font: { family: "'JetBrains Mono', monospace", size: 11 } } },
        y: { grid: { display: false }, ticks: { font: { size: 11.2, weight: "600" } } },
      },
    },
  });
}

function populateDistFilters() {
  const recs = DIST.anonymized_stress_records;
  const fill = (id, vals) => {
    const sel = document.getElementById(id);
    [...new Set(vals)].sort().forEach((v) => {
      const opt = document.createElement("option");
      opt.value = v;
      opt.textContent = v;
      sel.appendChild(opt);
    });
  };
  fill("f-vertical", recs.map((r) => r.vertical));
  fill("f-state", recs.map((r) => r.state));
}

function aggregateRecords(records, keyFn, orderedKeys = null) {
  const map = {};
  records.forEach((r) => {
    const k = keyFn(r);
    if (!map[k]) map[k] = [];
    map[k].push(r);
  });
  const keys = orderedKeys
    ? orderedKeys
    : Object.keys(map).sort((a, b) => map[b].length - map[a].length);
  return keys.map((k) => {
    const grp = map[k] || [];
    return {
      label: k,
      count: grp.length,
      pct: records.length ? Number(((grp.length / records.length) * 100).toFixed(1)) : 0,
      defaultCnt: grp.filter((x) => x.action === "Default").length,
      downgraded: grp.filter((x) => x.action === "Downgraded").length,
      negOutlook: grp.filter((x) => x.action === "Negative Outlook").length,
      debt: grp.reduce((a, x) => a + (x.bank_facilities_cr || 0), 0),
      medRev: median(grp.map((x) => x.rev_cr)),
      medPat: median(grp.map((x) => x.pat_margin_pct)),
      medDe: median(grp.map((x) => x.debt_equity)),
    };
  });
}

function renderDistributionsTab() {
  const fv = document.getElementById("f-vertical").value;
  const fa = document.getElementById("f-action").value;
  const fb = document.getElementById("f-band").value;
  const fs = document.getElementById("f-state").value;

  const filtered = DIST.anonymized_stress_records.filter((r) => {
    if (fv !== "ALL" && r.vertical !== fv) return false;
    if (fa !== "ALL" && r.action !== fa) return false;
    if (fb !== "ALL" && r.facility_band !== fb) return false;
    if (fs !== "ALL" && r.state !== fs) return false;
    return true;
  });

  const totDebt = filtered.reduce((a, r) => a + (r.bank_facilities_cr || 0), 0);
  document.getElementById("dist-count-label").textContent =
    `Active anonymized slice: n = ${filtered.length} of 58 operating firms (from 65 stress-flagged rationales parsed out of 3,500 CRISIL actions) · ${fmtCr(totDebt)} rated debt · Zero names`;

  const facBands = aggregateRecords(filtered, (r) => r.facility_band, ["< ₹25 Cr", "₹25–100 Cr", "₹100–500 Cr", "> ₹500 Cr"]);
  const revBands = aggregateRecords(filtered, (r) => r.rev_band, ["< ₹50 Cr", "₹50–200 Cr", "₹200–500 Cr", "> ₹500 Cr"]);
  const byVert = aggregateRecords(filtered, (r) => r.vertical);

  // FIX 6: Vertical Distribution Bar Chart using exact {label, count} fields (26, 10, 9, 6, 4, 3)
  if (CHARTS.vertDist) CHARTS.vertDist.destroy();
  CHARTS.vertDist = new Chart(document.getElementById("verticalDistChart").getContext("2d"), {
    type: "bar",
    data: {
      labels: byVert.map((v) => `${v.label} (${v.pct}%)`),
      datasets: [
        {
          label: "Stress-Flagged Operating Firms (n)",
          data: byVert.map((v) => v.count),
          backgroundColor: "#0f2942",
          borderRadius: 4,
        },
      ],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      indexAxis: "y",
      plugins: {
        legend: { display: false },
        tooltip: {
          callbacks: {
            label: (c) => {
              const v = byVert[c.dataIndex];
              return `${v.count} firms (${v.pct}%) · Rated debt: ${fmtCr(v.debt)}`;
            },
          },
        },
      },
      scales: {
        x: { beginAtZero: true, grid: { color: "#eceae3" }, ticks: { font: { family: "'JetBrains Mono', monospace", size: 11 } } },
        y: { grid: { display: false }, ticks: { font: { size: 11.2, weight: "600" } } },
      },
    },
  });

  // Chart 2: Facility Size Band (Count vs Rated Debt)
  if (CHARTS.sizeBand) CHARTS.sizeBand.destroy();
  CHARTS.sizeBand = new Chart(document.getElementById("sizeBandChart").getContext("2d"), {
    type: "bar",
    data: {
      labels: facBands.map((b) => b.label),
      datasets: [
        { label: "Stressed Issuer Count (n)", data: facBands.map((b) => b.count), backgroundColor: "#0f2942", borderRadius: 4, yAxisID: "y" },
        { label: "Aggregate Rated Debt (₹ Cr)", data: facBands.map((b) => Math.round(b.debt)), backgroundColor: "#b91c1c", borderRadius: 4, yAxisID: "y1" },
      ],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: { legend: { position: "top", labels: { boxWidth: 12, font: { size: 11 } } } },
      scales: {
        y: { beginAtZero: true, position: "left", grid: { color: "#eceae3" }, ticks: { font: { family: "'JetBrains Mono', monospace", size: 11 } } },
        y1: { beginAtZero: true, position: "right", grid: { drawOnChartArea: false }, ticks: { font: { family: "'JetBrains Mono', monospace", size: 11 }, callback: (v) => (v === 0 ? "₹0" : `₹${v.toLocaleString("en-IN")}`) } },
        x: { grid: { display: false }, ticks: { font: { size: 11.5 } } },
      },
    },
  });

  // Chart 3: Stress Drivers
  const dCounts = {};
  filtered.forEach((r) => (r.stress_tags || []).forEach((t) => { dCounts[t] = (dCounts[t] || 0) + 1; }));
  const sortedDrivers = Object.entries(dCounts).sort((a, b) => b[1] - a[1]);

  if (CHARTS.drivers) CHARTS.drivers.destroy();
  CHARTS.drivers = new Chart(document.getElementById("stressDriversChart").getContext("2d"), {
    type: "bar",
    data: {
      labels: sortedDrivers.map((d) => d[0]),
      datasets: [{ label: "Companies Citing Driver", data: sortedDrivers.map((d) => d[1]), backgroundColor: "#b91c1c", borderRadius: 4 }],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      indexAxis: "y",
      plugins: { legend: { display: false } },
      scales: {
        x: { beginAtZero: true, grid: { color: "#eceae3" }, ticks: { font: { family: "'JetBrains Mono', monospace", size: 11 } } },
        y: { grid: { display: false }, ticks: { font: { size: 11.2 } } },
      },
    },
  });

  // Table A: By Vertical × Rating Action
  document.getElementById("dist-vertical-tbody").innerHTML = byVert.length
    ? byVert
        .map(
          (r) => `
          <tr>
            <td><span class="co-name">${esc(r.label)}</span></td>
            <td class="num mono"><strong>${r.count}</strong> <span class="co-sub">(${r.pct}%)</span></td>
            <td class="num mono ${r.defaultCnt ? "neg" : ""}">${r.defaultCnt}</td>
            <td class="num mono neg">${r.downgraded}</td>
            <td class="num mono amber">${r.negOutlook}</td>
            <td class="num mono">${fmtCr(r.debt)}</td>
            <td class="num mono">${fmtCr(r.medRev)}</td>
            <td class="num mono">${r.medPat !== null ? r.medPat + "%" : "—"}</td>
            <td class="num mono">${r.medDe !== null ? r.medDe + "x" : "—"}</td>
          </tr>
        `
        )
        .join("")
    : `<tr><td colspan="9" style="text-align:center; padding:20px; color:#64748b;">No records match the active filter slice.</td></tr>`;

  const totDef = filtered.filter((x) => x.action === "Default").length;
  const totDwn = filtered.filter((x) => x.action === "Downgraded").length;
  const totNeg = filtered.filter((x) => x.action === "Negative Outlook").length;
  document.getElementById("dist-vertical-tfoot").innerHTML = `
    <tr style="background:#eef2f6; font-weight:700;">
      <td>Total Active Slice (Anonymized)</td>
      <td class="num mono">${filtered.length}</td>
      <td class="num mono">${totDef}</td>
      <td class="num mono">${totDwn}</td>
      <td class="num mono">${totNeg}</td>
      <td class="num mono">${fmtCr(totDebt)}</td>
      <td class="num mono">${fmtCr(median(filtered.map((x) => x.rev_cr)))}</td>
      <td class="num mono">${median(filtered.map((x) => x.pat_margin_pct)) !== null ? median(filtered.map((x) => x.pat_margin_pct)) + "%" : "—"}</td>
      <td class="num mono">${median(filtered.map((x) => x.debt_equity)) !== null ? median(filtered.map((x) => x.debt_equity)) + "x" : "—"}</td>
    </tr>
  `;

  // Table B1: Facility Size Band
  document.getElementById("dist-band-tbody").innerHTML = facBands
    .map(
      (b) => `
      <tr>
        <td><span class="co-name">${esc(b.label)}</span></td>
        <td class="num mono">${b.count}</td>
        <td class="num mono">${b.pct}%</td>
        <td class="num mono">${fmtCr(b.debt)}</td>
        <td class="num mono">${fmtCr(b.medRev)}</td>
      </tr>
    `
    )
    .join("");

  // Table B2: Revenue Band
  document.getElementById("dist-rev-tbody").innerHTML = revBands
    .map(
      (b) => `
      <tr>
        <td><span class="co-name">${esc(b.label)}</span></td>
        <td class="num mono">${b.count}</td>
        <td class="num mono">${b.pct}%</td>
        <td class="num mono">${fmtCr(b.debt)}</td>
        <td class="num mono">${b.medPat !== null ? b.medPat + "%" : "—"}</td>
      </tr>
    `
    )
    .join("");
}

function renderCompsChartsAndFilters() {
  const nonNbfc = SCREENER.vertical_summary.filter((v) => !v.vertical.includes("NBFC"));

  if (CHARTS.debtor) CHARTS.debtor.destroy();
  CHARTS.debtor = new Chart(document.getElementById("debtorDaysChart").getContext("2d"), {
    type: "bar",
    data: {
      labels: nonNbfc.map((v) => v.vertical.replace(" Processing", "").replace(" Contractors", "")),
      datasets: [
        { label: "FY24 Median Debtor Days", data: nonNbfc.map((v) => v.median_debtor_fy24), backgroundColor: "#94a3b8", borderRadius: 4 },
        { label: "FY26 Median Debtor Days", data: nonNbfc.map((v) => v.median_debtor_fy26), backgroundColor: "#0f2942", borderRadius: 4 },
      ],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: { legend: { position: "top", labels: { boxWidth: 12, font: { size: 11 } } } },
      scales: {
        y: { beginAtZero: true, grid: { color: "#eceae3" }, ticks: { font: { family: "'JetBrains Mono', monospace", size: 11 }, callback: (v) => `${v}d` } },
        x: { grid: { display: false }, ticks: { font: { size: 11 } } },
      },
    },
  });

  if (CHARTS.val) CHARTS.val.destroy();
  CHARTS.val = new Chart(document.getElementById("valuationChart").getContext("2d"), {
    type: "bar",
    data: {
      labels: SCREENER.vertical_summary.map((v) => v.vertical.replace(" Processing", "").replace(" Contractors", "").replace(" (Oxyzo)", "")),
      datasets: [
        { label: "Live Median P/E (x)", data: SCREENER.vertical_summary.map((v) => v.median_pe), backgroundColor: "#0f766e", borderRadius: 4, yAxisID: "y" },
        { label: "FY26 Median OPM (%)", data: SCREENER.vertical_summary.map((v) => v.median_opm_fy26), backgroundColor: "#d97706", borderRadius: 4, yAxisID: "y1" },
      ],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: { legend: { position: "top", labels: { boxWidth: 12, font: { size: 11 } } } },
      scales: {
        y: { beginAtZero: true, position: "left", grid: { color: "#eceae3" }, ticks: { font: { family: "'JetBrains Mono', monospace", size: 11 }, callback: (v) => `${v}x` } },
        y1: { beginAtZero: true, position: "right", grid: { drawOnChartArea: false }, ticks: { font: { family: "'JetBrains Mono', monospace", size: 11 }, callback: (v) => `${v}%` } },
        x: { grid: { display: false }, ticks: { font: { size: 10.8 } } },
      },
    },
  });

  const sel = document.getElementById("c-vertical");
  SCREENER.vertical_summary.forEach((v) => {
    const opt = document.createElement("option");
    opt.value = v.vertical;
    opt.textContent = `${v.vertical} (${v.count})`;
    sel.appendChild(opt);
  });
}

function renderCompsTable() {
  const fv = document.getElementById("c-vertical").value;
  const sortKey = document.getElementById("c-sort").value;
  const q = document.getElementById("c-search").value.trim().toLowerCase();

  let list = SCREENER.companies.filter((c) => {
    if (fv !== "ALL" && c.vertical !== fv) return false;
    if (q && !`${c.symbol} ${c.company} ${c.vertical} ${c.description}`.toLowerCase().includes(q)) return false;
    return true;
  });

  const numOrNeg = (v) => (v === null || v === undefined ? -99999 : v);
  list.sort((a, b) => {
    if (sortKey === "debtor_desc") return numOrNeg(b.debtor_days_fy26) - numOrNeg(a.debtor_days_fy26);
    if (sortKey === "debtor_delta") return numOrNeg(b.debtor_delta_2yr) - numOrNeg(a.debtor_delta_2yr);
    if (sortKey === "pe_desc") return numOrNeg(b.pe) - numOrNeg(a.pe);
    if (sortKey === "opm_desc") return numOrNeg(b.opm_fy26) - numOrNeg(a.opm_fy26);
    return numOrNeg(b.mcap_cr) - numOrNeg(a.mcap_cr);
  });

  document.getElementById("comps-tbody").innerHTML = list
    .map((c) => {
      const debCell =
        c.debtor_days_fy26 !== null
          ? `<span class="mono">${c.debtor_days_fy24 ?? "—"}d → <strong>${c.debtor_days_fy26}d</strong></span>` +
            (c.debtor_delta_2yr !== null
              ? `<span class="co-sub mono ${c.debtor_delta_2yr > 10 ? "neg" : c.debtor_delta_2yr < -10 ? "pos" : ""}">${c.debtor_delta_2yr > 0 ? "+" : ""}${c.debtor_delta_2yr}d (2yr)</span>`
              : "")
          : `<span class="mono">—</span>`;
      const peCell = c.pe ? `${c.pe}x` : "—";
      const pbSub = c.pb ? `<span class="co-sub mono">${c.pb}x P/B</span>` : "";
      return `
        <tr>
          <td><span class="co-name">${esc(c.company)}</span><span class="co-sub">${esc(c.symbol)} · ${esc(c.description)}</span></td>
          <td>${esc(c.vertical)}</td>
          <td class="num mono">${fmtCr(c.mcap_cr)}</td>
          <td class="num mono">${peCell}${pbSub}</td>
          <td class="num mono">${fmtCr(c.rev_latest_cr)}</td>
          <td class="num mono ${c.opm_fy26 >= 10 ? "pos" : ""}">${c.opm_fy26 !== null ? c.opm_fy26 + "%" : "—"}</td>
          <td class="num mono">${c.roce_pct !== null ? c.roce_pct + "%" : "—"}</td>
          <td class="num">${debCell}</td>
          <td class="num mono">${c.ccc_fy26 !== null ? c.ccc_fy26 + "d" : "—"}</td>
          <td class="num"><a class="ext-link" href="${esc(c.url)}" target="_blank" rel="noopener noreferrer">Screener ↗</a></td>
        </tr>
      `;
    })
    .join("");
}

function renderMethodTab() {
  const states = DIST.distributions.by_state.slice(0, 11);
  if (CHARTS.state) CHARTS.state.destroy();
  CHARTS.state = new Chart(document.getElementById("stateRiskChart").getContext("2d"), {
    type: "bar",
    data: {
      labels: states.map((s) => `${s.label} (n=${s.count})`),
      datasets: [{ label: "Aggregate Rated Bank Debt (₹ Cr)", data: states.map((s) => Math.round(s.total_debt_cr)), backgroundColor: "#0f2942", borderRadius: 4 }],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      indexAxis: "y",
      plugins: { legend: { display: false } },
      scales: {
        x: {
          beginAtZero: true,
          grid: { color: "#eceae3" },
          ticks: {
            font: { family: "'JetBrains Mono', monospace", size: 11 },
            callback: (v) => (v === 0 ? "₹0" : `₹${v.toLocaleString("en-IN")}`),
          },
        },
        y: { grid: { display: false }, ticks: { font: { size: 11.5 } } },
      },
    },
  });

  const rBuckets = DIST.distributions.by_rating_bucket.filter((b) => b.count > 0);
  if (CHARTS.rbucket) CHARTS.rbucket.destroy();
  CHARTS.rbucket = new Chart(document.getElementById("ratingBucketChart").getContext("2d"), {
    type: "bar",
    data: {
      labels: rBuckets.map((b) => `${b.label} (${b.pct}%)`),
      datasets: [{ label: "Stress-Flagged Operating Companies (n)", data: rBuckets.map((b) => b.count), backgroundColor: "#b91c1c", borderRadius: 4 }],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      indexAxis: "y",
      plugins: { legend: { display: false } },
      scales: {
        x: { beginAtZero: true, grid: { color: "#eceae3" }, ticks: { font: { family: "'JetBrains Mono', monospace", size: 11 } } },
        y: { grid: { display: false }, ticks: { font: { size: 11.5 } } },
      },
    },
  });
}

function switchTab(tabName) {
  document.querySelectorAll(".tab-btn").forEach((b) => {
    const on = b.dataset.tab === tabName;
    b.classList.toggle("active", on);
    b.setAttribute("aria-selected", on ? "true" : "false");
  });
  document.querySelectorAll(".tab-panel").forEach((p) => {
    p.classList.toggle("active", p.id === `panel-${tabName}`);
  });
}

function bindEvents() {
  document.getElementById("tabs-nav").addEventListener("click", (e) => {
    const btn = e.target.closest(".tab-btn");
    if (btn) switchTab(btn.dataset.tab);
  });

  ["f-vertical", "f-action", "f-band", "f-state"].forEach((id) => {
    document.getElementById(id).addEventListener("change", renderDistributionsTab);
  });

  document.getElementById("btn-clear-filters").addEventListener("click", () => {
    ["f-vertical", "f-action", "f-band", "f-state"].forEach((id) => {
      document.getElementById(id).value = "ALL";
    });
    renderDistributionsTab();
  });

  ["c-vertical", "c-sort", "c-search"].forEach((id) => {
    document.getElementById(id).addEventListener("input", renderCompsTable);
    document.getElementById(id).addEventListener("change", renderCompsTable);
  });
}

async function init() {
  const [r1, r2] = await Promise.all([
    fetch("data/sme_distributions.json"),
    fetch("data/screener_universe.json"),
  ]);
  DIST = await r1.json();
  SCREENER = await r2.json();

  renderTopMetrics();
  renderPulseTab();
  populateDistFilters();
  renderDistributionsTab();
  renderCompsChartsAndFilters();
  renderCompsTable();
  renderMethodTab();
  bindEvents();
}

init().catch((err) => {
  console.error(err);
  document.getElementById("verdict-text").textContent =
    "Failed to load scraped JSON snapshots. Serve over HTTP (e.g. python3 -m http.server 8080).";
});
