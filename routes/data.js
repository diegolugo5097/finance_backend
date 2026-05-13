const express = require("express");
const fs = require("fs");
const path = require("path");
const { verifyToken } = require("../middleware/auth");

const router = express.Router();

function userFile(username) {
  return path.join(__dirname, `../data/${username}.json`);
}

function defaultData(username) {
  return {
    perfil: { username, nombre: username, email: "" },
    ingresos: { mensual: 0 },
    deudas: [],
    gastos: [],
    colchon: { meta: 0, actual: 0, mensualAhorro: 0, mesesCubrir: 3 },
    metas: [],
    retiros: { montoPorRetiro: 0, nRetirosMes: 4 },
    historial: [],
    ultimaVisita: "",
  };
}

function readOrCreate(username) {
  const file = userFile(username);
  if (!fs.existsSync(file)) {
    const data = defaultData(username);
    fs.writeFileSync(file, JSON.stringify(data, null, 2));
    return data;
  }
  return JSON.parse(fs.readFileSync(file, "utf8"));
}

// GET /api/data
router.get("/", verifyToken, (req, res) => {
  res.json(readOrCreate(req.user.username));
});

// PUT /api/data
router.put("/", verifyToken, (req, res) => {
  const file = userFile(req.user.username);
  const data = req.body;
  data.perfil = { ...data.perfil, username: req.user.username };
  fs.writeFileSync(file, JSON.stringify(data, null, 2));
  res.json({ message: "Datos guardados", data });
});

// PATCH /api/data/:section
router.patch("/:section", verifyToken, (req, res) => {
  const allowed = ["ingresos", "deudas", "gastos", "colchon", "metas", "retiros", "perfil"];
  const section = req.params.section;

  if (!allowed.includes(section))
    return res.status(400).json({ error: "Sección no válida" });

  const data = readOrCreate(req.user.username);

  // { value: [...] } for arrays, plain object for objects
  data[section] = req.body.value !== undefined ? req.body.value : req.body;

  const file = userFile(req.user.username);
  fs.writeFileSync(file, JSON.stringify(data, null, 2));
  res.json({ message: `Sección '${section}' actualizada`, data });
});

module.exports = router;
