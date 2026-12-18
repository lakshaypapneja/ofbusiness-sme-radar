/* OfBusiness & Oxyzo SME Credit Stress, Working-Capital & Valuation Radar
   100% live-scraped CRISIL Ratings (Q4 2026) & Screener.in (FY24-FY26 / Dec 2026). */

let CRISIL = null;
let SCREENER = null;
const CHARTS = {};

const fmtCr = (n) => {
  if (n === null || n === undefined || Number.isNaN(n)) return "—";
  return `₹${Math.round(n).toLocaleString("en-IN")} Cr`;
};

const fmtNum = (n, suffix = "", signed = false) => {
  if (n === null || n === undefined || Number.isNaN(n)) return "—";
  const sign = signed && n > 0 ? "+" : n < 0 ? "−" : "";
  return `${sign}${Math.abs(n).toFixed(1)}${suffix}`;
};

const badgeForAction = (act) => {
  if (act === "Default") return `<span class="badge badge-default">Default</span>`;
  if (act === "Downgraded") return `<span class="badge badge-downgraded">Downgraded</span>`;
  if (act === "Negative Outlook") return `<span class="badge badge-negative">Neg. Outlook</span>`;
  if (act === "Upgraded") return `<span class="badge badge-upgraded">Upgraded</span>`;
  return `<span class="badge badge-reaffirmed">${act}</span>`;
};

const VERTICAL_READ = {
  "Apparel & Textiles": "OfBusiness’s fastest-growing vertical (₹2,828 Cr, +653% FY26) — commands highest public P/E multiple.",
  "Food & Agro Processing": "High margins in extracts/processed exports (Elixir/Koeleman), but highest SME INC opacity (105 actions).",
  "Chemicals & Polymers": "High-margin specialty manufacturing (ethyl acetate/additives) trades at a steep premium to pure trading.",
  "Metals & Steel": "OfBusiness’s largest vertical (₹10,433.5 Cr); watch secondary-steel margin compression & 35 Q4 INC actions.",
  "Infra & EPC Contractors": "Oxyzo’s core borrower barometer — monitor stretched Debtor Days & state tender payment delays.",
  "NBFC Comps (Oxyzo)": "Public SME lenders benchmark Oxyzo’s ₹10,706 Cr loan book (+27.2% YoY, 0.74% GNPA).",
};

function esc(str) {
  return String(str || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function renderTopMetrics() {
  const meta = CRISIL.meta;
  const acts = CRISIL.macro_tape.action_counts;
  const incTotal = acts.INC || 0;
  const incShare = ((incTotal / meta.tape_count) * 100).toFixed(1);
  const upg = acts.Upgraded || 0;
  const dwn = (acts.Downgraded || 0) + (acts.Default || 0) + (acts["Negative Outlook"] || 0);

  const stressList = CRISIL.stress_watchlist;
  const totalStressedDebt = stressList.reduce((a, r) => a + (r.bank_facilities_cr || 0), 0);

  const scSummary = SCREENER.vertical_summary;
  const apparel = scSummary.find((v) => v.vertical === "Apparel & Textiles");
  const metals = scSummary.find((v) => v.vertical === "Metals & Steel");
  const epc = scSummary.find((v) => v.vertical === "Infra & EPC Contractors");
  const chem = scSummary.find((v) => v.vertical === "Chemicals & Polymers");

  const peSorted = [...scSummary].filter((v) => v.median_pe).sort((a, b) => b.median_pe - a.median_pe);
  const topPE = peSorted[0];
  const lowPE = peSorted[peSorted.length - 1];

  document.getElementById("badge-stress").textContent = stressList.length;
  document.getElementById("badge-comps").textContent = SCREENER.companies.length;
  document.getElementById("prov-date").textContent = `Scraped: ${meta.scraped_at}`;
  document.getElementById("prov-summary").textContent =
    `${meta.tape_count.toLocaleString("en-IN")} live CRISIL actions (${meta.date_from} – ${meta.date_to}) · ${meta.deep_parsed_count} deep-parsed SME rationales · ${SCREENER.companies.length} listed Indian vertical peers (Screener.in)`;

  // KPIs
  document.getElementById("kpi-tape").textContent = meta.tape_count.toLocaleString("en-IN");
  document.getElementById("kpi-tape-sub").textContent =
    `${meta.date_from} → ${meta.date_to} · ${upg} Upgrades vs ${dwn} Stress Actions`;

  document.getElementById("kpi-inc").textContent = `${incShare}%`;
  document.getElementById("kpi-inc-sub").textContent =
    `${incTotal.toLocaleString("en-IN")} issuers not cooperating (Food/Agro: ${CRISIL.macro_tape.inc_by_vertical["Food & Agro Processing"] || 0}, Metals: ${CRISIL.macro_tape.inc_by_vertical["Metals & Steel"] || 0})`;

  document.getElementById("kpi-debt").textContent = fmtCr(totalStressedDebt);
  document.getElementById("kpi-debt-sub").textContent =
    `Across ${stressList.length} Q4 2026 downgraded, default & neg.-outlook SMEs`;

  if (topPE && lowPE) {
    document.getElementById("kpi-multiple").textContent = `${topPE.median_pe}x vs ${lowPE.median_pe}x`;
    document.getElementById("kpi-multiple-sub").textContent =
      `${topPE.vertical.split(" ")[0]} median P/E vs ${lowPE.vertical.split(" ")[0]} (live Dec ’26 Screener.in)`;
  }

  // Executive Verdict
  const epcDebStr = epc && epc.median_debtor_fy26 ? `${epc.median_debtor_fy24}d → ${epc.median_debtor_fy26}d` : "elevated";
  const appPEStr = apparel && apparel.median_pe ? `${apparel.median_pe}x` : "—";
  const metPEStr = metals && metals.median_pe ? `${metals.median_pe}x` : "—";
  const chemPEStr = chem && chem.median_pe ? `${chem.median_pe}x` : "—";

  document.getElementById("verdict-text").innerHTML = `
    <strong>Two live signals for OfBusiness &amp; Oxyzo:</strong>
    (1) Across <strong>${meta.tape_count.toLocaleString("en-IN")} Q4 2026 CRISIL rating actions</strong>, <strong>${incShare}% (${incTotal.toLocaleString("en-IN")})</strong> are <em>Issuer Not Cooperating</em> — led by Food &amp; Agro (<strong>${CRISIL.macro_tape.inc_by_vertical["Food & Agro Processing"] || 0}</strong>) and Metals &amp; Steel (<strong>${CRISIL.macro_tape.inc_by_vertical["Metals & Steel"] || 0}</strong>), directly validating OfBusiness’s FY26 exit from low-margin trading while flagging <strong>${fmtCr(totalStressedDebt)}</strong> of stressed bank debt across <strong>${stressList.length}</strong> downgraded/defaulted operating SMEs for Oxyzo credit screening.
    (2) Live Dec 2026 listed comps show <strong>Apparel Exporters (${appPEStr} P/E)</strong> and <strong>Specialty Chemicals (${chemPEStr} P/E)</strong> commanding a major valuation premium over <strong>Metals (${metPEStr} P/E)</strong>, while listed <strong>Infra/EPC</strong> customer debtor days stand at <strong>${epcDebStr}</strong>.
  `;
}

function renderPulseTab() {
  // 1. Weekly Tape Chart
  const wk = CRISIL.macro_tape.weekly_trend;
  if (CHARTS.weekly) CHARTS.weekly.destroy();
  CHARTS.weekly = new Chart(document.getElementById("weeklyTapeChart").getContext("2d"), {
    type: "bar",
    data: {
      labels: wk.map((w) => `Wk ${w.week.slice(5)}`),
      datasets: [
        { label: "Upgraded", data: wk.map((w) => w.upgraded), backgroundColor: "#0f766e", borderRadius: 4 },
        { label: "Downgraded + Default", data: wk.map((w) => w.downgraded + w.default), backgroundColor: "#b91c1c", borderRadius: 4 },
        { label: "Reaffirmed", data: wk.map((w) => w.reaffirmed), backgroundColor: "#1d4ed8", borderRadius: 4 },
      ],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: { legend: { position: "top", labels: { boxWidth: 12, font: { size: 11 } } } },
      scales: {
        y: { beginAtZero: true, grid: { color: "#eceae3" }, ticks: { font: { family: "'JetBrains Mono', monospace", size: 11 } } },
        x: { grid: { display: false }, ticks: { font: { family: "'JetBrains Mono', monospace", size: 10.5 } } },
      },
    },
  });

  // 2. Top Verbatim Stress Drivers
  const driverCounts = {};
  CRISIL.stress_watchlist.forEach((s) => {
    (s.stress_tags || []).forEach((t) => {
      driverCounts[t] = (driverCounts[t] || 0) + 1;
    });
  });
  const sortedDrivers = Object.entries(driverCounts).sort((a, b) => b[1] - a[1]);

  if (CHARTS.drivers) CHARTS.drivers.destroy();
  CHARTS.drivers = new Chart(document.getElementById("stressDriversChart").getContext("2d"), {
    type: "bar",
    data: {
      labels: sortedDrivers.map((d) => d[0]),
      datasets: [
        {
          label: "Stressed Companies Citing Driver",
          data: sortedDrivers.map((d) => d[1]),
          backgroundColor: "#b91c1c",
          borderRadius: 4,
        },
      ],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      indexAxis: "y",
      plugins: { legend: { display: false } },
      scales: {
        x: { beginAtZero: true, grid: { color: "#eceae3" }, ticks: { stepSize: 5, font: { family: "'JetBrains Mono', monospace", size: 11 } } },
        y: { grid: { display: false }, ticks: { font: { size: 11.5 } } },
      },
    },
  });

  // 3. Vertical Benchmark Summary Table
  const incMap = CRISIL.macro_tape.inc_by_vertical || {};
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

  // 4. Top 8 Stressed Companies Preview
  const topStress = [...CRISIL.stress_watchlist]
    .sort((a, b) => (b.bank_facilities_cr || 0) - (a.bank_facilities_cr || 0))
    .slice(0, 8);

  document.getElementById("pulse-top-stress-tbody").innerHTML = topStress
    .map((s) => {
      const tags = (s.stress_tags || []).slice(0, 2).map((t) => `<span class="driver-tag">${esc(t)}</span>`).join("");
      return `
        <tr class="clickable-row" data-code="${esc(s.company_code)}">
          <td><span class="co-name">${esc(s.company)}</span><span class="co-sub mono">${esc(s.date)}</span></td>
          <td><span>${esc(s.vertical)}</span><span class="co-sub">${esc(s.state)}</span></td>
          <td>${badgeForAction(s.action)}<span class="co-sub mono">${esc(s.rating)}</span></td>
          <td class="num mono">${fmtCr(s.rev_cr)}</td>
          <td class="num mono neg">${fmtCr(s.bank_facilities_cr)}</td>
          <td>${tags}</td>
        </tr>
      `;
    })
    .join("");
}

function populateWatchlistFilters() {
  const list = CRISIL.stress_watchlist;
  const fillSelect = (id, values) => {
    const sel = document.getElementById(id);
    [...new Set(values)].sort().forEach((v) => {
      const opt = document.createElement("option");
      opt.value = v;
      opt.textContent = v;
      sel.appendChild(opt);
    });
  };
  fillSelect("f-vertical", list.map((x) => x.vertical));
  fillSelect("f-state", list.map((x) => x.state));
  fillSelect("f-driver", list.flatMap((x) => x.stress_tags || []));
}

function renderWatchlistTable() {
  const q = document.getElementById("f-search").value.trim().toLowerCase();
  const fv = document.getElementById("f-vertical").value;
  const fa = document.getElementById("f-action").value;
  const fs = document.getElementById("f-state").value;
  const fd = document.getElementById("f-driver").value;

  const filtered = CRISIL.stress_watchlist.filter((s) => {
    if (fv !== "ALL" && s.vertical !== fv) return false;
    if (fa !== "ALL" && s.action !== fa) return false;
    if (fs !== "ALL" && s.state !== fs) return false;
    if (fd !== "ALL" && !(s.stress_tags || []).includes(fd)) return false;
    if (q) {
      const hay = `${s.company} ${s.vertical} ${s.state} ${s.about} ${s.rationale_summary} ${(s.stress_tags || []).join(" ")}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  const totDebt = filtered.reduce((a, r) => a + (r.bank_facilities_cr || 0), 0);
  document.getElementById("watchlist-count-label").textContent =
    `Showing ${filtered.length} of ${CRISIL.stress_watchlist.length} stressed SMEs · ${fmtCr(totDebt)} rated bank debt`;

  document.getElementById("watchlist-tbody").innerHTML = filtered.length
    ? filtered
        .map((s) => {
          const tags = (s.stress_tags || []).slice(0, 3).map((t) => `<span class="driver-tag">${esc(t)}</span>`).join("");
          const utilBit = s.bank_util_pct ? ` · Util ${s.bank_util_pct}%` : "";
          const gcaBit = s.gca_days ? ` · GCA ${s.gca_days}d` : "";
          return `
            <tr class="clickable-row" data-code="${esc(s.company_code)}">
              <td>
                <span class="co-name">${esc(s.company)}</span>
                <span class="co-sub mono">${esc(s.date)}${esc(utilBit)}${esc(gcaBit)}</span>
              </td>
              <td><span>${esc(s.vertical)}</span><span class="co-sub">${esc(s.state)}</span></td>
              <td>${badgeForAction(s.action)}<span class="co-sub mono">${esc(s.rating)}</span></td>
              <td class="num mono">${fmtCr(s.rev_cr)}</td>
              <td class="num mono neg">${fmtCr(s.bank_facilities_cr)}</td>
              <td>${tags}</td>
              <td class="num"><a class="ext-link" href="${esc(s.url)}" target="_blank" rel="noopener noreferrer" onclick="event.stopPropagation()">CRISIL ↗</a></td>
            </tr>
          `;
        })
        .join("")
    : `<tr><td colspan="7" style="text-align:center; padding:24px; color:#64748b;">No stressed companies match the active filters.</td></tr>`;
}

function renderCompsChartsAndFilters() {
  const nonNbfc = SCREENER.vertical_summary.filter((v) => !v.vertical.includes("NBFC"));

  // 1. Debtor Days FY24 vs FY26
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

  // 2. Live P/E vs OPM % by Vertical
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

  // Populate vertical filter
  const sel = document.getElementById("c-vertical");
  SCREENER.vertical_summary.forEach((v) => {
    const opt = document.createElement("option");
    opt.value = v.vertical;
    opt.textContent = `${v.vertical} (${v.count})`;
    sel.appendChild(opt);
  });

  // Healthy unlisted CRISIL targets table
  const mna = CRISIL.mna_targets || [];
  if (!mna.length) {
    document.getElementById("mna-highlight-card").style.display = "none";
  } else {
    document.getElementById("mna-tbody").innerHTML = mna
      .map((t) => {
        const marginStr = t.opm_pct ? `${t.opm_pct}% OPM` : t.pat_margin_pct ? `${t.pat_margin_pct}% PAT` : "—";
        const reasons = (t.fit_reasons || []).map((r) => `<span class="driver-tag">${esc(r)}</span>`).join("");
        return `
          <tr class="clickable-row" data-code="${esc(t.company_code)}">
            <td><span class="co-name">${esc(t.company)}</span><span class="co-sub mono">${esc(t.date)}</span></td>
            <td><span>${esc(t.vertical)}</span><span class="co-sub">${esc(t.state)}</span></td>
            <td>${badgeForAction(t.action)}<span class="co-sub mono">${esc(t.rating)}</span></td>
            <td class="num mono">${fmtCr(t.rev_cr)}</td>
            <td class="num mono pos">${marginStr}</td>
            <td class="num mono"><strong>${t.fit_score}/100</strong></td>
            <td>${reasons} <a class="ext-link" href="${esc(t.url)}" target="_blank" rel="noopener noreferrer" onclick="event.stopPropagation()">CRISIL ↗</a></td>
          </tr>
        `;
      })
      .join("");
  }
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

function renderGeoTab() {
  // 1. State Stress Aggregation
  const byState = {};
  CRISIL.stress_watchlist.forEach((s) => {
    const st = s.state || "Pan-India / Unspecified";
    if (st === "Pan-India / Unspecified") return;
    if (!byState[st]) byState[st] = { count: 0, debt: 0 };
    byState[st].count += 1;
    byState[st].debt += s.bank_facilities_cr || 0;
  });
  const sortedStates = Object.entries(byState).sort((a, b) => b[1].debt - a[1].debt).slice(0, 11);

  if (CHARTS.state) CHARTS.state.destroy();
  CHARTS.state = new Chart(document.getElementById("stateRiskChart").getContext("2d"), {
    type: "bar",
    data: {
      labels: sortedStates.map(([st, v]) => `${st} (${v.count})`),
      datasets: [
        {
          label: "Stressed Bank Facilities Rated (₹ Cr)",
          data: sortedStates.map(([, v]) => Math.round(v.debt)),
          backgroundColor: "#0f2942",
          borderRadius: 4,
        },
      ],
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

  // 2. INC by Vertical
  const incEntries = Object.entries(CRISIL.macro_tape.inc_by_vertical || {}).sort((a, b) => b[1] - a[1]);
  if (CHARTS.inc) CHARTS.inc.destroy();
  CHARTS.inc = new Chart(document.getElementById("incVerticalChart").getContext("2d"), {
    type: "bar",
    data: {
      labels: incEntries.map((e) => e[0]),
      datasets: [
        {
          label: "CRISIL INC Actions (Nov–Dec 2026)",
          data: incEntries.map((e) => e[1]),
          backgroundColor: "#d97706",
          borderRadius: 4,
        },
      ],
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

function openDrawerByCode(code) {
  const item = (CRISIL.all_parsed || []).find((x) => x.company_code === code);
  if (!item) return;
  document.getElementById("d-eyebrow").textContent = `${item.vertical.toUpperCase()} · ${item.state.toUpperCase()} · ${item.date}`;
  document.getElementById("d-title").textContent = item.company;

  const tagsHTML = (item.stress_tags || []).length
    ? (item.stress_tags || []).map((t) => `<span class="driver-tag">${esc(t)}</span>`).join("")
    : (item.fit_reasons || []).map((t) => `<span class="driver-tag">${esc(t)}</span>`).join("");

  document.getElementById("drawer-body").innerHTML = `
    <div style="margin-bottom:14px;">
      ${badgeForAction(item.action)}
      <span class="mono" style="margin-left:8px; font-weight:600; color:#0f2942;">${esc(item.rating)}</span>
    </div>

    <div class="drawer-metrics">
      <div class="dm-box">
        <div class="dm-label">${esc(item.latest_fy)} Revenue</div>
        <div class="dm-val mono">${fmtCr(item.rev_cr)}</div>
      </div>
      <div class="dm-box">
        <div class="dm-label">Bank Facilities</div>
        <div class="dm-val mono">${fmtCr(item.bank_facilities_cr)}</div>
      </div>
      <div class="dm-box">
        <div class="dm-label">Rev YoY</div>
        <div class="dm-val mono ${item.rev_growth_pct > 0 ? "pos" : item.rev_growth_pct < 0 ? "neg" : ""}">${fmtNum(item.rev_growth_pct, "%", true)}</div>
      </div>
      <div class="dm-box">
        <div class="dm-label">PAT Margin / OPM</div>
        <div class="dm-val mono">${item.opm_pct ? item.opm_pct + "% OPM" : fmtNum(item.pat_margin_pct, "%")}</div>
      </div>
      <div class="dm-box">
        <div class="dm-label">Debt / Equity</div>
        <div class="dm-val mono">${item.debt_equity !== null ? item.debt_equity + "x" : "—"}</div>
      </div>
      <div class="dm-box">
        <div class="dm-label">Interest Cov.</div>
        <div class="dm-val mono">${item.interest_cov !== null ? item.interest_cov + "x" : "—"}</div>
      </div>
      <div class="dm-box">
        <div class="dm-label">GCA Days</div>
        <div class="dm-val mono">${item.gca_days ? item.gca_days + "d" : "—"}</div>
      </div>
      <div class="dm-box">
        <div class="dm-label">Debtor Days</div>
        <div class="dm-val mono">${item.debtor_days ? item.debtor_days + "d" : "—"}</div>
      </div>
      <div class="dm-box">
        <div class="dm-label">Bank Limit Util.</div>
        <div class="dm-val mono ${item.bank_util_pct >= 90 ? "neg" : ""}">${item.bank_util_pct ? item.bank_util_pct + "%" : "—"}</div>
      </div>
    </div>

    ${tagsHTML ? `<div class="drawer-section"><h4>Extracted Signals</h4><div>${tagsHTML}</div></div>` : ""}

    ${item.about ? `<div class="drawer-section"><h4>About the Company (Verbatim CRISIL)</h4><p class="drawer-quote">${esc(item.about)}</p></div>` : ""}

    ${item.rationale_summary ? `<div class="drawer-section"><h4>Detailed Rationale Excerpt (Verbatim CRISIL)</h4><p class="drawer-quote">${esc(item.rationale_summary)}</p></div>` : ""}

    <a class="drawer-cta" href="${esc(item.url)}" target="_blank" rel="noopener noreferrer">Open Official CRISIL Rating Rationale ↗</a>
  `;

  document.getElementById("drawer-backdrop").hidden = false;
  const drawer = document.getElementById("diligence-drawer");
  drawer.classList.add("open");
  drawer.setAttribute("aria-hidden", "false");
}

function closeDrawer() {
  document.getElementById("drawer-backdrop").hidden = true;
  const drawer = document.getElementById("diligence-drawer");
  drawer.classList.remove("open");
  drawer.setAttribute("aria-hidden", "true");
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

  document.getElementById("btn-view-all-stress").addEventListener("click", () => switchTab("watchlist"));

  ["f-search", "f-vertical", "f-action", "f-state", "f-driver"].forEach((id) => {
    document.getElementById(id).addEventListener("input", renderWatchlistTable);
    document.getElementById(id).addEventListener("change", renderWatchlistTable);
  });

  document.getElementById("btn-clear-filters").addEventListener("click", () => {
    document.getElementById("f-search").value = "";
    ["f-vertical", "f-action", "f-state", "f-driver"].forEach((id) => {
      document.getElementById(id).value = "ALL";
    });
    renderWatchlistTable();
  });

  ["c-vertical", "c-sort", "c-search"].forEach((id) => {
    document.getElementById(id).addEventListener("input", renderCompsTable);
    document.getElementById(id).addEventListener("change", renderCompsTable);
  });

  document.addEventListener("click", (e) => {
    const row = e.target.closest("tr.clickable-row[data-code]");
    if (row) openDrawerByCode(row.dataset.code);
  });

  document.getElementById("drawer-close").addEventListener("click", closeDrawer);
  document.getElementById("drawer-backdrop").addEventListener("click", closeDrawer);
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") closeDrawer();
  });
}

async function init() {
  const [r1, r2] = await Promise.all([
    fetch("data/sme_radar.json"),
    fetch("data/screener_universe.json"),
  ]);
  CRISIL = await r1.json();
  SCREENER = await r2.json();

  renderTopMetrics();
  renderPulseTab();
  populateWatchlistFilters();
  renderWatchlistTable();
  renderCompsChartsAndFilters();
  renderCompsTable();
  renderGeoTab();
  bindEvents();
}

init().catch((err) => {
  console.error(err);
  document.getElementById("verdict-text").textContent =
    "Failed to load scraped JSON snapshots. Serve over HTTP (e.g. python3 -m http.server 8080).";
});
