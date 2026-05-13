const express = require("express");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const fs = require("fs");
const path = require("path");
const { SECRET } = require("../middleware/auth");

const router = express.Router();
const usersFile = path.join(__dirname, "../data/users.json");

function readUsers() { return JSON.parse(fs.readFileSync(usersFile, "utf8")); }
function writeUsers(users) { fs.writeFileSync(usersFile, JSON.stringify(users, null, 2)); }

function emptyFinanceData(username, nombre, ingresoMensual = 0) {
  return {
    perfil: { username, nombre, email: "" },
    ingresos: { mensual: ingresoMensual },
    deudas: [], gastos: [],
    colchon: { meta: 0, actual: 0, mensualAhorro: 0, mesesCubrir: 3 },
    metas: [],
    retiros: { montoPorRetiro: 0, nRetirosMes: 4 },
    historial: [],
    ultimaVisita: "",
  };
}

router.post("/register", async (req, res) => {
  const { username, nombre, email, password, ingresoMensual } = req.body;
  if (!username || !nombre || !email || !password)
    return res.status(400).json({ error: "Todos los campos son requeridos" });

  const users = readUsers();
  if (users.find((u) => u.username === username))
    return res.status(409).json({ error: "El usuario ya existe" });

  const hash = await bcrypt.hash(password, 10);
  // darkMode defaults to false on register
  users.push({ username, nombre, email, password: hash, darkMode: false });
  writeUsers(users);

  const userDataFile = path.join(__dirname, `../data/${username}.json`);
  fs.writeFileSync(userDataFile, JSON.stringify(emptyFinanceData(username, nombre, parseFloat(ingresoMensual) || 0), null, 2));

  const token = jwt.sign({ username, nombre, email }, SECRET, { expiresIn: "7d" });
  res.json({ token, user: { username, nombre, email, darkMode: false } });
});

router.post("/login", async (req, res) => {
  const { username, password } = req.body;
  if (!username || !password)
    return res.status(400).json({ error: "Usuario y contraseña requeridos" });

  const users = readUsers();
  const user = users.find((u) => u.username === username);
  if (!user) return res.status(401).json({ error: "Usuario no encontrado" });

  const valid = await bcrypt.compare(password, user.password);
  if (!valid) return res.status(401).json({ error: "Contraseña incorrecta" });

  const token = jwt.sign({ username: user.username, nombre: user.nombre, email: user.email }, SECRET, { expiresIn: "7d" });
  // Return darkMode so frontend can apply it immediately on login
  res.json({ token, user: { username: user.username, nombre: user.nombre, email: user.email, darkMode: user.darkMode ?? false } });
});

module.exports = router;
