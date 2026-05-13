const express = require("express");
const fs = require("fs");
const path = require("path");
const ExcelJS = require("exceljs");
const { verifyToken } = require("../middleware/auth");

const router = express.Router();

function userFile(username) {
  return path.join(__dirname, `../data/${username}.json`);
}

const INDIGO = "FF4F46E2";
const LIGHT_INDIGO = "FFEEF2FF";
const GREEN = "FF16A34A";
const LIGHT_GREEN = "FFF0FDF4";
const RED = "FFDC2626";
const LIGHT_RED = "FFFEF2F2";
const AMBER = "FFD97706";
const LIGHT_AMBER = "FFFFFBEB";
const GRAY_HEADER = "FF1E293B";
const LIGHT_GRAY = "FFF8FAFC";
const WHITE = "FFFFFFFF";

function colStyle(wb, color, bgColor, bold = false) {
  return { font: { color: { argb: color }, bold, name: "Arial", size: 11 }, fill: { type: "pattern", pattern: "solid", fgColor: { argb: bgColor } } };
}

// POST /api/export — body: { meses: ["2024-01","2024-02",...] }
router.post("/", verifyToken, async (req, res) => {
  const file = userFile(req.user.username);
  if (!fs.existsSync(file)) return res.status(404).json({ error: "Datos no encontrados" });

  const data = JSON.parse(fs.readFileSync(file, "utf8"));
  const historial = data.historial || [];
  const mesesSolicitados = req.body.meses || historial.map((h) => h.mes);
  const snapshots = historial.filter((h) => mesesSolicitados.includes(h.mes)).sort((a, b) => a.mes.localeCompare(b.mes));

  if (!snapshots.length) return res.status(400).json({ error: "No hay datos para los meses seleccionados" });

  const wb = new ExcelJS.Workbook();
  wb.creator = "Finanzas Personales";
  wb.created = new Date();

  // ─── SHEET 1: Resumen mensual ───────────────────────────────────────────────
  const ws1 = wb.addWorksheet("Resumen mensual");
  ws1.columns = [
    { key: "mes", width: 14 },
    { key: "ingreso", width: 18 },
    { key: "gastos", width: 18 },
    { key: "deudas", width: 18 },
    { key: "metas", width: 18 },
    { key: "ahorro", width: 18 },
    { key: "colchon", width: 20 },
  ];

  const h1 = ws1.addRow(["Mes", "Ingreso", "Gastos", "Deudas", "Metas", "Ahorro disponible", "Colchón acum."]);
  h1.eachCell((cell) => {
    cell.font = { bold: true, color: { argb: WHITE }, name: "Arial", size: 11 };
    cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: GRAY_HEADER } };
    cell.alignment = { horizontal: "center" };
    cell.border = { bottom: { style: "thin", color: { argb: "FF334155" } } };
  });

  const fmt = '$#,##0;($#,##0);"-"';
  snapshots.forEach((s) => {
    const row = ws1.addRow([s.mes, s.ingreso, s.gastos, s.deudas, s.metas, s.ahorro, s.colchon]);
    row.getCell(2).numFmt = fmt;
    row.getCell(3).numFmt = fmt;
    row.getCell(4).numFmt = fmt;
    row.getCell(5).numFmt = fmt;
    row.getCell(6).numFmt = fmt;
    row.getCell(7).numFmt = fmt;
    row.getCell(2).font = { color: { argb: "FF0F172A" }, name: "Arial", size: 11 };
    row.getCell(3).font = { color: { argb: "FFDC2626" }, name: "Arial", size: 11 };
    row.getCell(4).font = { color: { argb: "FFDC2626" }, name: "Arial", size: 11 };
    row.getCell(5).font = { color: { argb: "FF7C3AED" }, name: "Arial", size: 11 };
    row.getCell(6).font = { color: { argb: "FF16A34A" }, name: "Arial", size: 11, bold: true };
    row.getCell(7).font = { color: { argb: "FF0369A1" }, name: "Arial", size: 11 };
    row.eachCell((cell, i) => {
      cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: i % 2 === 0 ? "FFFAFAFA" : WHITE } };
      cell.alignment = { horizontal: i === 1 ? "left" : "right" };
    });
  });

  // Totals row
  const lastDataRow = snapshots.length + 1;
  const totRow = ws1.addRow([
    "Promedio",
    `=AVERAGE(B2:B${lastDataRow})`,
    `=AVERAGE(C2:C${lastDataRow})`,
    `=AVERAGE(D2:D${lastDataRow})`,
    `=AVERAGE(E2:E${lastDataRow})`,
    `=AVERAGE(F2:F${lastDataRow})`,
    `=MAX(G2:G${lastDataRow})`,
  ]);
  totRow.eachCell((cell, i) => {
    cell.font = { bold: true, name: "Arial", size: 11, color: { argb: GRAY_HEADER } };
    cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: LIGHT_GRAY } };
    cell.numFmt = i > 1 ? fmt : "General";
    cell.border = { top: { style: "thin", color: { argb: "FFE2E8F0" } } };
  });

  // ─── CHART 1: Ingresos vs Gastos vs Ahorro ──────────────────────────────────
  const chart1 = wb.addChart("bar", { grouping: "clustered" });
  chart1.title = { name: "Ingresos, gastos y ahorro mensual" };

  const mesLabels = { ref: `Resumen mensual!$A$2:$A$${lastDataRow}` };
  chart1.addSeries({ name: "Ingreso", ref: `Resumen mensual!$B$2:$B$${lastDataRow}`, labels: mesLabels, fill: { color: INDIGO.slice(2) } });
  chart1.addSeries({ name: "Gastos", ref: `Resumen mensual!$C$2:$C$${lastDataRow}`, labels: mesLabels, fill: { color: RED.slice(2) } });
  chart1.addSeries({ name: "Ahorro", ref: `Resumen mensual!$F$2:$F$${lastDataRow}`, labels: mesLabels, fill: { color: GREEN.slice(2) } });

  chart1.setPosition("I2", "R20");
  ws1.addChart(chart1);

  // ─── CHART 2: Colchón acumulado (line) ──────────────────────────────────────
  const chart2 = wb.addChart("line", {});
  chart2.title = { name: "Evolución del colchón" };
  chart2.addSeries({ name: "Colchón", ref: `Resumen mensual!$G$2:$G$${lastDataRow}`, labels: mesLabels, fill: { color: "0369A1" } });
  chart2.setPosition("I22", "R40");
  ws1.addChart(chart2);

  // ─── SHEET 2: Detalle de gastos ─────────────────────────────────────────────
  const ws2 = wb.addWorksheet("Gastos por mes");
  ws2.columns = [
    { key: "mes", width: 12 },
    { key: "descripcion", width: 28 },
    { key: "categoria", width: 16 },
    { key: "monto", width: 16 },
  ];

  const h2 = ws2.addRow(["Mes", "Descripción", "Categoría", "Monto"]);
  h2.eachCell((cell) => {
    cell.font = { bold: true, color: { argb: WHITE }, name: "Arial", size: 11 };
    cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: GRAY_HEADER } };
    cell.alignment = { horizontal: "center" };
  });

  snapshots.forEach((s) => {
    (s.detalleGastos || []).forEach((g) => {
      const row = ws2.addRow([s.mes, g.nombre, g.categoria, g.monto]);
      row.getCell(4).numFmt = fmt;
      row.getCell(4).font = { color: { argb: "FFDC2626" }, name: "Arial", size: 11 };
    });
  });

  // ─── SHEET 3: Metas de ahorro ───────────────────────────────────────────────
  const ws3 = wb.addWorksheet("Metas de ahorro");
  ws3.columns = [
    { key: "mes", width: 12 },
    { key: "nombre", width: 28 },
    { key: "categoria", width: 16 },
    { key: "total", width: 16 },
    { key: "ahorrado", width: 16 },
    { key: "pct", width: 12 },
  ];

  const h3 = ws3.addRow(["Mes cierre", "Meta", "Categoría", "Costo total", "Ahorrado", "% progreso"]);
  h3.eachCell((cell) => {
    cell.font = { bold: true, color: { argb: WHITE }, name: "Arial", size: 11 };
    cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: GRAY_HEADER } };
    cell.alignment = { horizontal: "center" };
  });

  snapshots.forEach((s) => {
    (s.detalleMetas || []).forEach((m, idx) => {
      const row = ws3.addRow([
        s.mes,
        m.nombre,
        m.categoria,
        m.total,
        m.ahorrado || 0,
        `=IF(D${ws3.rowCount},E${ws3.rowCount}/D${ws3.rowCount},0)`,
      ]);
      row.getCell(4).numFmt = fmt;
      row.getCell(5).numFmt = fmt;
      row.getCell(6).numFmt = "0.0%";
      row.getCell(6).font = { color: { argb: "FF7C3AED" }, name: "Arial", size: 11 };
    });
  });

  res.setHeader("Content-Type", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
  res.setHeader("Content-Disposition", `attachment; filename="finanzas_${req.user.username}.xlsx"`);

  await wb.xlsx.write(res);
  res.end();
});

module.exports = router;
