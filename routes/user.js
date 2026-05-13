const express = require("express");
const bcrypt = require("bcryptjs");
const fs = require("fs");
const path = require("path");
const { verifyToken } = require("../middleware/auth");

const router = express.Router();
const usersFile = path.join(__dirname, "../data/users.json");

function readUsers() { return JSON.parse(fs.readFileSync(usersFile, "utf8")); }
function writeUsers(users) { fs.writeFileSync(usersFile, JSON.stringify(users, null, 2)); }

// GET /api/user/profile — includes darkMode preference
router.get("/profile", verifyToken, (req, res) => {
  const users = readUsers();
  const user = users.find((u) => u.username === req.user.username);
  if (!user) return res.status(404).json({ error: "Usuario no encontrado" });
  const { password: _, ...safeUser } = user;
  res.json(safeUser);
});

// PUT /api/user/profile — accepts darkMode boolean
router.put("/profile", verifyToken, async (req, res) => {
  const { nombre, email, currentPassword, newPassword, darkMode } = req.body;
  const users = readUsers();
  const idx = users.findIndex((u) => u.username === req.user.username);
  if (idx === -1) return res.status(404).json({ error: "Usuario no encontrado" });

  const user = users[idx];
  if (nombre !== undefined) user.nombre = nombre;
  if (email !== undefined) user.email = email;
  if (darkMode !== undefined) user.darkMode = darkMode;

  if (newPassword) {
    if (!currentPassword) return res.status(400).json({ error: "Se requiere la contraseña actual" });
    const valid = await bcrypt.compare(currentPassword, user.password);
    if (!valid) return res.status(401).json({ error: "Contraseña actual incorrecta" });
    user.password = await bcrypt.hash(newPassword, 10);
  }

  users[idx] = user;
  writeUsers(users);

  // Sync in user data file
  const userDataFile = path.join(__dirname, `../data/${user.username}.json`);
  if (fs.existsSync(userDataFile)) {
    const data = JSON.parse(fs.readFileSync(userDataFile, "utf8"));
    if (nombre !== undefined) data.perfil.nombre = user.nombre;
    if (email !== undefined) data.perfil.email = user.email;
    fs.writeFileSync(userDataFile, JSON.stringify(data, null, 2));
  }

  const { password: _, ...safeUser } = user;
  res.json({ message: "Perfil actualizado", user: safeUser });
});

module.exports = router;
