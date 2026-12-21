import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { hasAuthSession, subscribeToAuthSession } from "../../lib/auth.js";
import { DashboardNavBar } from "../../components/DashboardNavBar.jsx";
import { DashboardFooter } from "../../components/DashboardFooter.jsx";
import { Icon } from "../../components/Icon.jsx";
import "./dashboard.css";

const materialColumns = [
  "Estimate ID", "Project / estimate", "Work type", "Dimensions", "Mix / specification",
  "Wastage", "Cement", "Sand", "Aggregate", "Bricks / tiles", "Adhesive / grout",
  "Area / volume", "Status", "Updated", "Notes",
];

const materialColumnGroups = [
  { label: "Estimate details", span: 3, tone: "identity" },
  { label: "Dimensions & mix", span: 3, tone: "calculation" },
  { label: "Material quantities", span: 6, tone: "results" },
  { label: "Record details", span: 3, tone: "record" },
];

const materialGroupStarts = [3, 6, 12];

const materialRecords = [
  {
    id: "MAT-008",
    fields: [
      "MAT-008", "Ground floor slab", "Concrete", "5 × 4 × 0.15 m", "M15 · 1 : 2 : 4",
      "5%", "20 bags", "1.39 m³", "2.77 m³", "—", "—", "3.00 m³",
      "Completed", "03 Dec 2026", "Nominal mix estimate",
    ],
  },
  {
    id: "MAT-007",
    fields: [
      "MAT-007", "Boundary wall", "Brickwork", "5 × 3 × 0.23 m", "190 × 90 × 90 mm · 1 : 6",
      "5%", "5 bags", "0.95 m³", "—", "1,812 bricks", "—", "3.45 m³",
      "Completed", "03 Dec 2026", "No openings deducted",
    ],
  },
  {
    id: "MAT-006",
    fields: [
      "MAT-006", "Living room walls", "Plaster", "30 m² · 12 mm", "1 : 4",
      "5%", "3 bags", "0.40 m³", "—", "—", "—", "30 m²",
      "Completed", "02 Dec 2026", "Single-side plaster",
    ],
  },
  {
    id: "MAT-005",
    fields: [
      "MAT-005", "Kitchen flooring", "Flooring", "20 m²", "600 × 600 mm · 3 mm joint",
      "5%", "—", "—", "—", "59 tiles", "6 bags · 2.7 kg grout", "20 m²",
      "Completed", "02 Dec 2026", "Adhesive coverage: 4 m² / bag",
    ],
  },
  {
    id: "MAT-004",
    fields: [
      "MAT-004", "Garden pathway", "Concrete", "8 × 1.2 × 0.1 m", "M10 · 1 : 3 : 6",
      "7%", "9 bags", "1.13 m³", "2.27 m³", "—", "—", "0.96 m³",
      "In progress", "01 Dec 2026", "Pathway slab estimate",
    ],
  },
  {
    id: "MAT-003",
    fields: [
      "MAT-003", "Store room wall", "Brickwork", "3 × 2.8 × 0.115 m", "190 × 90 × 90 mm · 1 : 5",
      "5%", "2 bags", "0.35 m³", "—", "735 bricks", "—", "0.97 m³",
      "In progress", "30 Nov 2026", "Verify wall openings on site",
    ],
  },
  {
    id: "MAT-002",
    fields: [
      "MAT-002", "Exterior finish", "Plaster", "45 m² · 15 mm", "1 : 5",
      "8%", "5 bags", "0.83 m³", "—", "—", "—", "45 m²",
      "Completed", "28 Nov 2026", "Exterior surface estimate",
    ],
  },
  {
    id: "MAT-001",
    fields: [
      "MAT-001", "Bedroom flooring", "Flooring", "16 m²", "600 × 600 mm · 3 mm joint",
      "8%", "—", "—", "—", "47 tiles", "5 bags · 2.5 kg grout", "16 m²",
      "Completed", "26 Nov 2026", "Adhesive coverage: 4 m² / bag",
    ],
  },
];

function getMaterialColumnTone(index) {
  if (index < 3) return "identity";
  if (index < 6) return "calculation";
  if (index < 12) return "results";
  return "record";
}

function RecentMaterialEstimates() {
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("All estimates");
  const [page, setPage] = useState(1);
  const pageSize = 5;

  const filteredRecords = useMemo(() => {
    const searchTerm = query.trim().toLowerCase();
    return materialRecords.filter((record) => {
      const matchesQuery = !searchTerm || record.fields.join(" ").toLowerCase().includes(searchTerm);
      const matchesStatus = statusFilter === "All estimates" || record.fields[12] === statusFilter;
      return matchesQuery && matchesStatus;
    });
  }, [query, statusFilter]);

  const pageCount = Math.max(1, Math.ceil(filteredRecords.length / pageSize));
  const visibleRecords = filteredRecords.slice((page - 1) * pageSize, page * pageSize);

  function exportCsv() {
    const escapeCell = (value) => `"${value.replaceAll('"', '""')}"`;
    const csv = [
      materialColumns.map(escapeCell).join(","),
      ...filteredRecords.map((record) => record.fields.map(escapeCell).join(",")),
    ].join("\r\n");
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8;" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = "calderys-material-estimates.csv";
    link.click();
    URL.revokeObjectURL(url);
  }

  return (
    <section id="records" className="section-block records-section">
      <div className="section-heading records-heading">
        <div>
          <h2>Recent material estimates</h2>
          <p>Construction quantities, grouped and ready to review.</p>
        </div>
        <button className="text-link" type="button" onClick={() => setStatusFilter("All estimates")}>
          View all estimates <Icon name="arrow" size={15} />
        </button>
      </div>

      <div className="records-card">
        <div className="table-toolbar">
          <div className="record-tabs" role="group" aria-label="Filter estimates by status">
            {["All estimates", "Completed", "In progress"].map((filter) => (
              <button
                className={statusFilter === filter ? "record-tab active" : "record-tab"}
                key={filter}
                type="button"
                aria-pressed={statusFilter === filter}
                onClick={() => {
                  setStatusFilter(filter);
                  setPage(1);
                }}
              >
                {filter}
                {filter === "All estimates" && <span className="tab-count">{materialRecords.length}</span>}
              </button>
            ))}
          </div>
          <div className="table-actions">
            <label className="table-search">
              <Icon name="search" size={16} />
              <input
                aria-label="Search material estimates"
                placeholder="Search estimates..."
                value={query}
                onChange={(event) => {
                  setQuery(event.target.value);
                  setPage(1);
                }}
              />
            </label>
            <button className="secondary-button export-button" type="button" onClick={exportCsv}>
              <Icon name="download" size={16} /> Export
            </button>
          </div>
        </div>

        <div className="table-caption">
          <div className="caption-copy">
            <span className="caption-indicator" /> Sample material estimates
            <span className="field-count">{materialColumns.length} fields</span>
          </div>
          <span className="scroll-hint">
            <span>Scroll horizontally to view all fields</span><span className="scroll-arrows">← →</span>
          </span>
        </div>

        <div className="table-scroller" role="region" aria-label="Material estimate records table. Scroll horizontally to view all fields." tabIndex={0}>
          <table className="records-table">
            <colgroup>
              <col className="col-id" /><col className="col-name" />
              {materialColumns.slice(2).map((column) => <col className="col-data" key={column} />)}
            </colgroup>
            <thead>
              <tr className="group-row">
                {materialColumnGroups.map((group, index) => (
                  <th
                    className={`group-${group.tone} ${index === 0 ? "identity-group" : ""}`}
                    colSpan={group.span}
                    key={group.label}
                    scope="colgroup"
                  >
                    {group.label}
                  </th>
                ))}
              </tr>
              <tr className="column-row">
                {materialColumns.map((column, index) => (
                  <th
                    className={`column-${getMaterialColumnTone(index)} ${materialGroupStarts.includes(index) ? "group-start" : ""} ${index === 0 ? "pinned-column pinned-id" : ""} ${index === 1 ? "pinned-column pinned-name" : ""}`}
                    key={column}
                    scope="col"
                  >
                    {column}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {visibleRecords.map((record) => (
                <tr key={record.id}>
                  {record.fields.map((field, index) => (
                    <td
                      className={`column-${getMaterialColumnTone(index)} ${materialGroupStarts.includes(index) ? "group-start" : ""} ${index === 0 ? "pinned-column pinned-id id-cell" : ""} ${index === 1 ? "pinned-column pinned-name name-cell" : ""} ${index === 12 ? "status-cell" : ""} ${index === 14 ? "notes-cell" : ""}`}
                      key={`${record.id}-${materialColumns[index]}`}
                      title={field}
                    >
                      {index === 12 ? (
                        <span className={`status-pill ${field === "Completed" ? "completed" : "in-progress"}`}>
                          <span />{field}
                        </span>
                      ) : field}
                    </td>
                  ))}
                </tr>
              ))}
              {visibleRecords.length === 0 && (
                <tr><td className="empty-row" colSpan={materialColumns.length}>No estimates found. Try a different search or filter.</td></tr>
              )}
            </tbody>
          </table>
        </div>

        <div className="table-footer">
          <p>
            Showing <strong>{filteredRecords.length ? (page - 1) * pageSize + 1 : 0}–{Math.min(page * pageSize, filteredRecords.length)}</strong>
            {" "}of <strong>{filteredRecords.length}</strong> estimates
          </p>
          <div className="pagination">
            <button type="button" aria-label="Previous page" disabled={page <= 1} onClick={() => setPage(page - 1)}>
              <Icon name="chevron" size={16} className="rotate-left" />
            </button>
            <span>Page <strong>{page}</strong> of <strong>{pageCount}</strong></span>
            <button type="button" aria-label="Next page" disabled={page >= pageCount} onClick={() => setPage(page + 1)}>
              <Icon name="chevron" size={16} className="rotate-right" />
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}

const initialMaterialInputs = {
  wastage: "5",
  concreteLength: "5",
  concreteWidth: "4",
  concreteDepth: "0.15",
  concreteMix: "1:2:4",
  wallLength: "5",
  wallHeight: "3",
  wallThickness: "0.23",
  openingArea: "0",
  brickLength: "190",
  brickWidth: "90",
  brickHeight: "90",
  brickJoint: "10",
  mortarMix: "1:6",
  plasterArea: "30",
  plasterThickness: "12",
  plasterMix: "1:4",
  floorArea: "20",
  tileLength: "600",
  tileWidth: "600",
  tileJoint: "3",
  adhesiveCoverage: "4",
};

const materialTypes = [
  { type: "concrete", title: "Concrete", description: "Cement, sand & aggregate", icon: "grid", tone: "blue" },
  { type: "brickwork", title: "Brickwork", description: "Bricks & mortar quantities", icon: "calculator", tone: "amber" },
  { type: "plaster", title: "Plaster", description: "Cement & sand by area", icon: "file", tone: "violet" },
  { type: "flooring", title: "Flooring", description: "Tiles, adhesive & grout", icon: "refresh", tone: "green" },
];

function formatMaterialNumber(value, maximumFractionDigits = 2) {
  return value.toLocaleString("en-IN", { maximumFractionDigits });
}

function MaterialCalculator({ materialType, onMaterialTypeChange }) {
  const [unit, setUnit] = useState("metric");
  const [inputs, setInputs] = useState(initialMaterialInputs);
  const unitFactor = unit === "metric" ? 1 : 0.3048;
  const areaUnitFactor = unitFactor * unitFactor;
  const dimensionUnit = unit === "metric" ? "m" : "ft";
  const areaUnit = unit === "metric" ? "m²" : "ft²";

  function updateInput(key, value) {
    setInputs((current) => ({ ...current, [key]: value }));
  }

  const estimate = useMemo(() => {
    function numberInput(key, allowZero = false) {
      const value = Number(inputs[key]);
      if (!Number.isFinite(value) || (allowZero ? value < 0 : value <= 0)) return null;
      return value;
    }

    const wastage = Number(inputs.wastage);
    if (!Number.isFinite(wastage) || wastage < 0 || wastage > 100) return null;
    const wasteFactor = 1 + wastage / 100;
    const ratioParts = (value) => value.split(":").map(Number);
    const cementBagCount = (cementVolume) => Math.ceil((cementVolume * 1440) / 50);
    const volumeText = (cubicMetres) => `${formatMaterialNumber(cubicMetres)} m³`;
    const volumeNote = (cubicMetres) => `${formatMaterialNumber(cubicMetres * 35.3147)} ft³`;

    if (materialType === "concrete") {
      const length = numberInput("concreteLength");
      const width = numberInput("concreteWidth");
      const depth = numberInput("concreteDepth");
      if (length === null || width === null || depth === null) return null;

      const wetVolume = length * unitFactor * width * unitFactor * depth * unitFactor;
      const dryVolume = wetVolume * 1.54 * wasteFactor;
      const [cementPart, sandPart, aggregatePart] = ratioParts(inputs.concreteMix);
      const totalParts = cementPart + sandPart + aggregatePart;
      const cementVolume = (dryVolume * cementPart) / totalParts;
      const sandVolume = (dryVolume * sandPart) / totalParts;
      const aggregateVolume = (dryVolume * aggregatePart) / totalParts;

      return {
        summary: `Concrete volume: ${volumeText(wetVolume)} (${volumeNote(wetVolume)})`,
        results: [
          { label: "Cement", value: `${cementBagCount(cementVolume)} bags`, note: `${formatMaterialNumber(cementVolume * 1440, 0)} kg · 50 kg bags` },
          { label: "Sand", value: volumeText(sandVolume), note: volumeNote(sandVolume) },
          { label: "Coarse aggregate", value: volumeText(aggregateVolume), note: volumeNote(aggregateVolume) },
        ],
      };
    }

    if (materialType === "brickwork") {
      const length = numberInput("wallLength");
      const height = numberInput("wallHeight");
      const thickness = numberInput("wallThickness");
      const openings = numberInput("openingArea", true);
      if (length === null || height === null || thickness === null || openings === null) return null;

      const wallArea = Math.max(length * height - openings, 0) * areaUnitFactor;
      const wallVolume = wallArea * thickness * unitFactor;
      if (wallVolume <= 0) return null;
      const brickLength = Number(inputs.brickLength) / 1000;
      const brickWidth = Number(inputs.brickWidth) / 1000;
      const brickHeight = Number(inputs.brickHeight) / 1000;
      const joint = Number(inputs.brickJoint) / 1000;
      if (![brickLength, brickWidth, brickHeight, joint].every((value) => Number.isFinite(value) && value > 0)) {
        return null;
      }

      const modularBrickVolume = (brickLength + joint) * (brickWidth + joint) * (brickHeight + joint);
      const brickVolume = brickLength * brickWidth * brickHeight;
      const baseBrickCount = wallVolume / modularBrickVolume;
      const mortarVolume = Math.max(wallVolume - baseBrickCount * brickVolume, 0);
      const dryMortarVolume = mortarVolume * 1.33 * wasteFactor;
      const [cementPart, sandPart] = ratioParts(inputs.mortarMix);
      const totalParts = cementPart + sandPart;
      const cementVolume = (dryMortarVolume * cementPart) / totalParts;
      const sandVolume = (dryMortarVolume * sandPart) / totalParts;

      return {
        summary: `Net wall volume: ${volumeText(wallVolume)} · opening area deducted`,
        results: [
          { label: "Bricks", value: `${Math.ceil(baseBrickCount * wasteFactor).toLocaleString("en-IN")} bricks`, note: `${wastage}% wastage included` },
          { label: "Cement", value: `${cementBagCount(cementVolume)} bags`, note: `${formatMaterialNumber(cementVolume * 1440, 0)} kg · 50 kg bags` },
          { label: "Sand for mortar", value: volumeText(sandVolume), note: volumeNote(sandVolume) },
        ],
      };
    }

    if (materialType === "plaster") {
      const area = numberInput("plasterArea");
      const thickness = numberInput("plasterThickness");
      if (area === null || thickness === null) return null;

      const plasterArea = area * areaUnitFactor;
      const dryVolume = ((plasterArea * thickness) / 1000) * 1.33 * wasteFactor;
      const [cementPart, sandPart] = ratioParts(inputs.plasterMix);
      const totalParts = cementPart + sandPart;
      const cementVolume = (dryVolume * cementPart) / totalParts;
      const sandVolume = (dryVolume * sandPart) / totalParts;

      return {
        summary: `Plaster area: ${formatMaterialNumber(plasterArea)} m² · ${inputs.plasterThickness} mm thick`,
        results: [
          { label: "Cement", value: `${cementBagCount(cementVolume)} bags`, note: `${formatMaterialNumber(cementVolume * 1440, 0)} kg · 50 kg bags` },
          { label: "Sand", value: volumeText(sandVolume), note: volumeNote(sandVolume) },
          { label: "Plaster volume", value: volumeText((plasterArea * thickness) / 1000), note: `${wastage}% wastage included in materials` },
        ],
      };
    }

    const area = numberInput("floorArea");
    const tileLength = Number(inputs.tileLength);
    const tileWidth = Number(inputs.tileWidth);
    const joint = Number(inputs.tileJoint);
    const adhesiveCoverage = numberInput("adhesiveCoverage");
    if (
      area === null ||
      ![tileLength, tileWidth, joint].every((value) => Number.isFinite(value) && value > 0) ||
      adhesiveCoverage === null
    ) {
      return null;
    }

    const floorArea = area * areaUnitFactor;
    const areaWithWastage = floorArea * wasteFactor;
    const tileArea = (tileLength * tileWidth) / 1_000_000;
    const tileCount = Math.ceil(areaWithWastage / tileArea);
    const adhesiveBags = Math.ceil(areaWithWastage / adhesiveCoverage);
    const groutKgPerSquareMetre =
      ((tileLength + tileWidth) / (tileLength * tileWidth)) *
      joint *
      8 *
      0.001 *
      1600;
    const groutKg = floorArea * groutKgPerSquareMetre * wasteFactor;

    return {
      summary: `Floor area: ${formatMaterialNumber(floorArea)} m² · ${formatMaterialNumber(floorArea * 10.7639)} ft²`,
      results: [
        { label: "Tiles", value: `${tileCount.toLocaleString("en-IN")} tiles`, note: `${tileLength} × ${tileWidth} mm · ${wastage}% wastage included` },
        { label: "Tile adhesive", value: `${adhesiveBags} bags`, note: `${inputs.adhesiveCoverage} m² coverage per bag` },
        { label: "Grout", value: `${formatMaterialNumber(groutKg, 1)} kg`, note: `${inputs.tileJoint} mm joint · estimated 8 mm depth` },
      ],
    };
  }, [inputs, materialType, unitFactor, areaUnitFactor]);

  function field(key, label, suffix, options = {}) {
    return (
      <label className="material-field" key={key}>
        <span>{label}</span>
        <span className="material-input-wrap">
          <input
            type="number"
            min={options.min ?? (options.allowZero ? 0 : 0.01)}
            max={options.max}
            step={options.step ?? "any"}
            value={inputs[key]}
            onChange={(event) => updateInput(key, event.target.value)}
          />
          <span>{suffix}</span>
        </span>
      </label>
    );
  }

  function choice(key, label, options) {
    return (
      <label className="material-field" key={key}>
        <span>{label}</span>
        <select value={inputs[key]} onChange={(event) => updateInput(key, event.target.value)}>
          {options.map((option) => (
            <option key={option.value} value={option.value}>{option.label}</option>
          ))}
        </select>
      </label>
    );
  }

  return (
    <section id="material-calculator" className="section-block material-section">
      <div className="section-heading">
        <div>
          <h2>Construction material calculator</h2>
          <p>Estimate material quantities for common construction work.</p>
        </div>
        <span className="material-estimate-label">ESTIMATES ONLY</span>
      </div>

      <div className="material-calculator">
        <div className="material-type-tabs" role="group" aria-label="Choose construction calculation">
          {[
            ["concrete", "Concrete"],
            ["brickwork", "Brickwork"],
            ["plaster", "Plaster"],
            ["flooring", "Flooring"],
          ].map(([type, label]) => (
            <button
              className={materialType === type ? "material-type-tab active" : "material-type-tab"}
              type="button"
              key={type}
              aria-pressed={materialType === type}
              onClick={() => onMaterialTypeChange(type)}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="material-calculator-body">
          <div className="material-inputs">
            <div className="material-settings">
              <label className="material-field">
                <span>Measurement units</span>
                <select value={unit} onChange={(event) => setUnit(event.target.value)}>
                  <option value="metric">Metric (m, m²)</option>
                  <option value="imperial">Imperial (ft, ft²)</option>
                </select>
              </label>
              {field("wastage", "Wastage allowance", "%", { min: 0, max: 100, step: 1, allowZero: true })}
            </div>

            {materialType === "concrete" && (
              <div className="material-field-grid">
                {field("concreteLength", "Length", dimensionUnit)}
                {field("concreteWidth", "Width", dimensionUnit)}
                {field("concreteDepth", "Depth / thickness", dimensionUnit)}
                {choice("concreteMix", "Nominal mix ratio", [
                  { value: "1:1.5:3", label: "M20 nominal · 1 : 1.5 : 3" },
                  { value: "1:2:4", label: "M15 nominal · 1 : 2 : 4" },
                  { value: "1:3:6", label: "M10 nominal · 1 : 3 : 6" },
                ])}
              </div>
            )}

            {materialType === "brickwork" && (
              <>
                <div className="material-field-grid">
                  {field("wallLength", "Wall length", dimensionUnit)}
                  {field("wallHeight", "Wall height", dimensionUnit)}
                  {field("wallThickness", "Wall thickness", dimensionUnit)}
                  {field("openingArea", "Door / window openings", areaUnit, { min: 0, allowZero: true })}
                  {field("brickLength", "Brick length", "mm")}
                  {field("brickWidth", "Brick width", "mm")}
                  {field("brickHeight", "Brick height", "mm")}
                  {field("brickJoint", "Mortar joint", "mm")}
                  {choice("mortarMix", "Mortar mix ratio", [
                    { value: "1:4", label: "1 : 4" },
                    { value: "1:5", label: "1 : 5" },
                    { value: "1:6", label: "1 : 6" },
                  ])}
                </div>
                <p className="material-field-hint">Brick dimensions are actual sizes; mortar joints are added to estimate the brick count.</p>
              </>
            )}

            {materialType === "plaster" && (
              <div className="material-field-grid">
                {field("plasterArea", "Plaster area", areaUnit)}
                {field("plasterThickness", "Plaster thickness", "mm")}
                {choice("plasterMix", "Cement : sand ratio", [
                  { value: "1:4", label: "1 : 4" },
                  { value: "1:5", label: "1 : 5" },
                  { value: "1:6", label: "1 : 6" },
                ])}
              </div>
            )}

            {materialType === "flooring" && (
              <div className="material-field-grid">
                {field("floorArea", "Floor area", areaUnit)}
                {field("tileLength", "Tile length", "mm")}
                {field("tileWidth", "Tile width", "mm")}
                {field("tileJoint", "Grout joint width", "mm")}
                {field("adhesiveCoverage", "Adhesive coverage per bag", "m²")}
                <p className="material-field-hint">Adhesive and grout quantities are estimates. Check product coverage and tile-maker guidance.</p>
              </div>
            )}
          </div>

          <aside className="material-results" aria-live="polite">
            <span className="material-results-eyebrow">MATERIAL ESTIMATE</span>
            {estimate ? (
              <>
                <p className="material-results-summary">{estimate.summary}</p>
                <div className="material-result-list">
                  {estimate.results.map((result) => (
                    <div className="material-result-row" key={result.label}>
                      <span>{result.label}</span>
                      <strong>{result.value}</strong>
                      <small>{result.note}</small>
                    </div>
                  ))}
                </div>
              </>
            ) : (
              <p className="material-results-empty">Enter valid positive dimensions and quantities to see an estimate.</p>
            )}
            <p className="material-results-disclaimer">
              Approximate quantities only. Confirm mix design, site conditions, local standards, and supplier coverage with a qualified professional.
            </p>
          </aside>
        </div>
      </div>
    </section>
  );
}

export function Dashboard() {
  const navigate = useNavigate();
  const [authorized, setAuthorized] = useState(false);
  const [materialType, setMaterialType] = useState("concrete");

  useEffect(() => {
    document.title = "Material Calculator | Calderys";
    const description = "Estimate construction materials for concrete, brickwork, plaster, and flooring.";
    let descriptionMeta = document.querySelector('meta[name="description"]');
    if (!descriptionMeta) {
      descriptionMeta = document.createElement("meta");
      descriptionMeta.name = "description";
      document.head.append(descriptionMeta);
    }
    descriptionMeta.content = description;
  }, []);

  useEffect(() => {
    const updateAuthorization = () => setAuthorized(hasAuthSession());
    const unsubscribe = subscribeToAuthSession(updateAuthorization);
    updateAuthorization();

    return unsubscribe;
  }, []);

  useEffect(() => {
    if (!hasAuthSession()) {
      navigate("/login", { replace: true });
    }
  }, [navigate]);

  if (!authorized) {
    return (
      <main className="auth-loading" aria-live="polite">
        <span className="auth-spinner" />
        <span>Checking your session...</span>
      </main>
    );
  }

  return (
    <div className="app-shell">
      <DashboardNavBar />
      <main id="top" className="content-shell">
        <div className="breadcrumb">
          <span>Workspace</span><span className="breadcrumb-slash">/</span><strong>Material estimates</strong>
        </div>
        <section className="welcome-row">
          <div>
            <div className="eyebrow"><span className="eyebrow-dot" /> CONSTRUCTION ESTIMATOR</div>
            <h1>Welcome back <span className="wave">✦</span></h1>
            <p className="welcome-copy">Plan construction materials, review estimates, and keep project quantities together.</p>
          </div>
          <button
            className="primary-button"
            type="button"
            onClick={() => document.getElementById("material-calculator")?.scrollIntoView({ behavior: "smooth" })}
          >
            <Icon name="plus" size={17} /> New Project
          </button>
        </section>

        <section className="stat-grid" aria-label="Material estimate summary">
          <article className="stat-card">
            <div className="stat-top"><span className="stat-icon blue"><Icon name="grid" /></span><span className="stat-context">Project history</span></div>
            <p className="stat-label">Material estimates</p><p className="stat-value">{materialRecords.length}</p><p className="stat-foot">Sample project records</p>
          </article>
          <article className="stat-card">
            <div className="stat-top"><span className="stat-icon green"><Icon name="check" /></span><span className="stat-context">Available now</span></div>
            <p className="stat-label">Construction work types</p><p className="stat-value">4</p><p className="stat-foot">Concrete, brickwork, plaster & flooring</p>
          </article>
          <article className="stat-card">
            <div className="stat-top"><span className="stat-icon violet"><Icon name="percent" /></span><span className="stat-context">Editable</span></div>
            <p className="stat-label">Default wastage</p><p className="stat-value">5<small>%</small></p><p className="stat-foot">Change it per estimate</p>
          </article>
          <article className="stat-card">
            <div className="stat-top"><span className="stat-icon amber"><Icon name="refresh" /></span><span className="stat-context">Selectable</span></div>
            <p className="stat-label">Measurement systems</p><p className="stat-value">2</p><p className="stat-foot">Metric and imperial</p>
          </article>
        </section>

        <section id="calculator-library" className="section-block">
          <div className="section-heading">
            <div><h2>Construction work types</h2><p>Choose the material estimate you want to prepare.</p></div>
          </div>
          <div className="calculator-grid">
            {materialTypes.map((material) => (
              <button
                className="calculator-card material-type-card"
                key={material.type}
                type="button"
                onClick={() => {
                  setMaterialType(material.type);
                  document.getElementById("material-calculator")?.scrollIntoView({ behavior: "smooth" });
                }}
              >
                <span className={`calculator-icon ${material.tone}`}><Icon name={material.icon} size={19} /></span>
                <span className="calculator-card-copy">
                  <strong>{material.title}</strong><small>{material.description}</small>
                </span>
                <Icon className="calculator-arrow" name="arrow" size={15} />
              </button>
            ))}
          </div>
        </section>

        <MaterialCalculator materialType={materialType} onMaterialTypeChange={setMaterialType} />
        <RecentMaterialEstimates />
      </main>
      <DashboardFooter />
    </div>
  );
}

export default Dashboard;