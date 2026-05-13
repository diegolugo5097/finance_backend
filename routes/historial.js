const express = require("express");
const fs = require("fs");
const path = require("path");
const { verifyToken } = require("../middleware/auth");

const router = express.Router();

function userFile(username) {
  return path.join(__dirname, `../data/${username}.json`);
}

function buildSnapshot(data, mesLabel) {
  const totalDeudas = (data.deudas || []).reduce((a, d) => a + (d.cuota || 0), 0);
  const totalGastos = (data.gastos || []).reduce((a, g) => a + (g.monto || 0), 0);
  const ingreso = data.ingresos?.mensual || 0;
  const ahorro = Math.max(0, ingreso - totalDeudas - totalGastos);
  const totalMetas = (data.metas || []).reduce((a, m) => {
    const falt = Math.max(0, (m.total || 0) - (m.ahorrado || 0));
    return a + (m.mesesRestantes > 0 ? Math.ceil(falt / m.mesesRestantes) : 0);
  }, 0);
  return {
    mes: mesLabel,
    ingreso,
    gastos: totalGastos,
    deudas: totalDeudas,
    metas: totalMetas,
    ahorro,
    colchon: data.colchon?.actual || 0,
    detalleGastos: data.gastos || [],
    detalleDeudas: data.deudas || [],
    detalleMetas: data.metas || [],
  };
}

// GET /api/historial — also triggers auto-snapshot of previous month if missing
router.get("/", verifyToken, (req, res) => {
  const file = userFile(req.user.username);
  if (!fs.existsSync(file)) return res.status(404).json({ error: "Datos no encontrados" });

  const data = JSON.parse(fs.readFileSync(file, "utf8"));
  if (!data.historial) data.historial = [];

  // Auto-snapshot: check if previous month is missing
  const ahora = new Date();
  const prevMonth = new Date(ahora.getFullYear(), ahora.getMonth() - 1, 1);
  const prevLabel = `${prevMonth.getFullYear()}-${String(prevMonth.getMonth() + 1).padStart(2, "0")}`;
  const lastVisit = data.ultimaVisita || "";
  const hoyLabel = `${ahora.getFullYear()}-${String(ahora.getMonth() + 1).padStart(2, "0")}-${String(ahora.getDate()).padStart(2, "0")}`;

  let snapshotAdded = false;

  // Only run once per day per user
  if (lastVisit !== hoyLabel) {
    data.ultimaVisita = hoyLabel;

    // If previous month snapshot doesn't exist, create it from current data
    const existe = data.historial.find((h) => h.mes === prevLabel);
    if (!existe) {
      const snapshot = buildSnapshot(data, prevLabel);
      data.historial.push(snapshot);
      data.historial.sort((a, b) => a.mes.localeCompare(b.mes));
      snapshotAdded = true;
    }

    fs.writeFileSync(file, JSON.stringify(data, null, 2));
  }

  res.json({ historial: data.historial, snapshotAdded, prevLabel: snapshotAdded ? prevLabel : null });
});

// DELETE /api/historial/:mes
router.delete("/:mes", verifyToken, (req, res) => {
  const file = userFile(req.user.username);
  if (!fs.existsSync(file)) return res.status(404).json({ error: "Datos no encontrados" });
  const data = JSON.parse(fs.readFileSync(file, "utf8"));
  data.historial = (data.historial || []).filter((h) => h.mes !== req.params.mes);
  fs.writeFileSync(file, JSON.stringify(data, null, 2));
  res.json({ message: "Snapshot eliminado" });
});

module.exports = router;
