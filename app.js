import { I18N } from "./translations.js";

const $ = (id) => document.getElementById(id);

const els = {
  authPanel: $("authPanel"),
  appPanel: $("appPanel"),
  adminPanel: $("adminPanel"),
  userGreeting: $("userGreeting"),
  logoutBtn: $("logoutBtn"),
  tabRegister: $("tabRegister"),
  tabLogin: $("tabLogin"),
  registerForm: $("registerForm"),
  regStep1: $("regStep1"),
  regStep2: $("regStep2"),
  regNextBtn: $("regNextBtn"),
  regBackBtn: $("regBackBtn"),
  loginForm: $("loginForm"),
  regNombre: $("regNombre"),
  regApellido: $("regApellido"),
  regCedula: $("regCedula"),
  regCorreo: $("regCorreo"),
  regPassword: $("regPassword"),
  regPassword2: $("regPassword2"),
  logCorreo: $("logCorreo"),
  logPassword: $("logPassword"),
  morbBtn: $("morbilidadBtn"),
  morbPanel: $("morbilidadPanel"),
  morbList: $("morbilidadList"),
  morbForm: $("morbilidadForm"),
  msgPanel: $("msgPanel"),
  addPersonBtn: $("addPersonBtn"),
  pendingList: $("pendingList"),
  menuBtn: $("menuBtn"),
  closeMenuBtn: $("closeMenuBtn"),
  overlay: $("overlay"),
  sidebar: $("sidebar"),
  adminVer: $("adminVer"),
  adminCrear: $("adminCrear"),
  adminCrearForm: $("adminCrearForm"),
  adminBanForm: $("adminBanForm"),
  adminList: $("adminList"),
  baneadosList: $("baneadosList"),
};

const mf = {
  fecha: $("mFecha"),
  nombre: $("mNombre"),
  edad: $("mEdad"),
  sexo: $("mSexo"),
  cedula: $("mCedula"),
  direccion: $("mDireccion"),
  diagnostico: $("mDiagnostico"),
  tratamiento: $("mTratamiento"),
};

let token = localStorage.getItem("ws_token") || "";
let currentUser = JSON.parse(localStorage.getItem("ws_user") || "null");
let msgTimer;
let pendingCasos = [];

let lang = localStorage.getItem("ws_lang") || "es";
if (!I18N[lang]) lang = "es";

let theme = localStorage.getItem("ws_theme") || "white";
if (!["white", "black", "dynamic"].includes(theme)) theme = "white";

const ADMIN_EMAIL = "josemariamaiquetia@gmail.com";
const isAdmin = () => !!(currentUser && String(currentUser.correo || "").toLowerCase() === ADMIN_EMAIL);

function updateAdminVisibility() {
  const sec = document.getElementById("adminSection");
  if (sec) sec.classList.toggle("hidden", !isAdmin());
}

function t(key) {
  let cur = I18N[lang];
  for (const part of key.split(".")) {
    if (cur == null) return key;
    cur = cur[part];
  }
  return cur == null ? key : cur;
}

function applyLang() {
  document.documentElement.lang = lang;
  document.querySelectorAll("[data-i18n]").forEach((el) => {
    el.textContent = t(el.dataset.i18n);
  });
  document.querySelectorAll("[data-i18n-label]").forEach((el) => {
    el.childNodes[0].nodeValue = t(el.dataset.i18nLabel);
  });
  document.querySelectorAll(".seg-btn[data-lang]").forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.lang === lang);
  });
  renderPending();
  renderMorbListHeader();
  if (!els.adminPanel.classList.contains("hidden")) loadAdminLists();
}

function applyTheme() {
  document.body.setAttribute("data-theme", theme);
  document.querySelectorAll(".seg-btn[data-theme]").forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.theme === theme);
  });
}

function saveLang(l) {
  lang = l;
  localStorage.setItem("ws_lang", l);
  applyLang();
}

function saveTheme(th) {
  theme = th;
  localStorage.setItem("ws_theme", th);
  applyTheme();
}

// ---------- Sidebar / menú ----------
function openMenu() {
  els.sidebar.classList.add("open");
  els.overlay.classList.remove("hidden");
}
function closeMenu() {
  els.sidebar.classList.remove("open");
  els.overlay.classList.add("hidden");
}

els.menuBtn.addEventListener("click", openMenu);
els.closeMenuBtn.addEventListener("click", closeMenu);
els.overlay.addEventListener("click", closeMenu);

document.querySelectorAll(".seg-btn[data-lang]").forEach((btn) => {
  btn.addEventListener("click", () => {
    saveLang(btn.dataset.lang);
    closeMenu();
  });
});
document.querySelectorAll(".seg-btn[data-theme]").forEach((btn) => {
  btn.addEventListener("click", () => {
    saveTheme(btn.dataset.theme);
  });
});
document.querySelectorAll(".side-item[data-action]").forEach((btn) => {
  btn.addEventListener("click", () => openAdmin(btn.dataset.action));
});

// ---------- Administración ----------
function openAdmin(action) {
  if (!token || !currentUser) {
    msg(t("msgs.no_autorizado"), "error");
    closeMenu();
    return;
  }
  if (!isAdmin()) {
    msg(t("msgs.no_admin"), "error");
    closeMenu();
    return;
  }
  closeMenu();
  showApp();
  els.adminPanel.classList.remove("hidden");
  els.appPanel.classList.add("hidden");
  els.adminCrearForm.classList.add("hidden");
  els.adminBanForm.classList.add("hidden");
  if (action === "crear") els.adminCrearForm.classList.remove("hidden");
  if (action === "ban") els.adminBanForm.classList.remove("hidden");
  loadAdminLists();
}

async function loadAdminLists() {
  loadUsuarios();
  loadBaneados();
}

async function loadUsuarios() {
  const data = await api("/api/usuarios", { auth: true });
  if (!data.ok) { msg(t("msgs.no_autorizado"), "error"); return; }
  renderUsuarios(data.usuarios || []);
}

function renderUsuarios(usuarios) {
  els.adminList.innerHTML = "";
  if (!usuarios.length) {
    els.adminList.insertAdjacentHTML("beforeend", '<p class="admin-empty">' + t("admin.sin_perfiles") + "</p>");
    return;
  }
  for (const u of usuarios) {
    const div = document.createElement("div");
    div.className = "profile-row";
    const meta = [u.correo, "C.I. " + (u.cedula || "—")].join(" · ");
    div.innerHTML =
      '<div class="pr-info"><div class="pr-name">' + esc(u.nombre + " " + u.apellido) + "</div>" +
      '<div class="pr-meta">' + esc(meta) + "</div></div>" +
      '<button class="del" type="button" data-id="' + u.id + '">' + t("eliminar") + "</button>";
    els.adminList.appendChild(div);
  }
  els.adminList.querySelectorAll(".del").forEach((btn) => {
    btn.addEventListener("click", () => {
      if (!window.confirm(t("admin.confirmar_eliminar"))) return;
      api("/api/usuarios", { method: "DELETE", auth: true, body: { id: Number(btn.dataset.id) } })
        .then((data) => {
          msg(data.ok ? t("msgs.perfil_eliminado") : t("msgs.error_general"), data.ok ? "ok" : "error");
          if (data.ok) loadUsuarios();
        });
    });
  });
}

async function loadBaneados() {
  const data = await api("/api/baneados", { auth: true });
  if (!data.ok) return;
  els.baneadosList.innerHTML = "";
  const arr = data.baneados || [];
  if (!arr.length) {
    els.baneadosList.insertAdjacentHTML("beforeend", '<p class="admin-empty">' + t("admin.sin_baneados") + "</p>");
    return;
  }
  arr.forEach((c) => {
    els.baneadosList.insertAdjacentHTML("beforeend", '<span class="ban-chip">' + esc(c) + "</span>");
  });
}

els.adminVer.addEventListener("click", () => { els.adminCrearForm.classList.add("hidden"); els.adminBanForm.classList.add("hidden"); loadAdminLists(); });
els.adminCrear.addEventListener("click", () => { els.adminCrearForm.classList.toggle("hidden"); els.adminBanForm.classList.add("hidden"); });

els.adminCrearForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  clearInvalid(els.adminCrearForm);
  let bad = false;
  const ids = ["admNombre", "admApellido", "admCedula", "admCorreo", "admPassword"];
  for (const idf of ids) {
    if (!$(idf).value.trim()) { markInvalid($(idf)); bad = true; }
  }
  if (bad) { msg(t("msgs.marca_rojo"), "error"); return; }
  const data = await api("/api/usuarios", {
    method: "POST", auth: true,
    body: {
      nombre: $("admNombre").value.trim(),
      apellido: $("admApellido").value.trim(),
      cedula: $("admCedula").value.trim(),
      correo: $("admCorreo").value.trim(),
      password: $("admPassword").value,
    },
  });
  if (!data.ok) return adminBad(data, els.adminCrearForm);
  msg(t("msgs.perfil_creado"), "ok");
  els.adminCrearForm.reset();
  els.adminCrearForm.classList.add("hidden");
  loadUsuarios();
});

els.adminBanForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  clearInvalid(els.adminBanForm);
  const email = $("banCorreo").value.trim();
  if (!email) { markInvalid($("banCorreo")); msg(t("msgs.completo"), "error"); return; }
  const data = await api("/api/baneados", { method: "POST", auth: true, body: { correo: email } });
  if (!data.ok) return adminBad(data, els.adminBanForm);
  msg(t("msgs.correo_baneado_ok"), "ok");
  $("banCorreo").value = "";
  loadBaneados();
});

function adminBad(data, form) {
  switch (data.error) {
    case "correo_registrado": markInvalid($("admCorreo")); msg(t("msgs.correo_registrado"), "error"); break;
    case "cedula_registrada": markInvalid($("admCedula")); msg(t("msgs.cedula_registrada"), "error"); break;
    case "correo_invalido": markInvalid($("admCorreo")); msg(t("msgs.correo_invalido"), "error"); break;
    case "correo_baneado": markInvalid($("admCorreo")); msg(t("msgs.correo_baneado"), "error"); break;
    case "password_invalida": markInvalid($("admPassword")); msg(t("msgs.password_invalida"), "error"); break;
    default: msg(t("msgs.error_general"), "error");
  }
  return;
}

function esc(v) {
  return String(v).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

// ---------- Morbilidad ----------
function readCaso() {
  return {
    fecha: mf.fecha.value,
    nombreCompleto: mf.nombre.value.trim(),
    edad: mf.edad.value.trim(),
    sexo: mf.sexo.value,
    cedula: mf.cedula.value.trim(),
    direccion: mf.direccion.value.trim(),
    diagnostico: mf.diagnostico.value.trim(),
    tratamiento: mf.tratamiento.value.trim(),
  };
}

function renderPending() {
  const list = els.pendingList;
  list.innerHTML = "";
  if (!pendingCasos.length) {
    list.insertAdjacentHTML("beforeend", '<p class="pending-empty">' + t("pending_empty") + "</p>");
    return;
  }
  pendingCasos.forEach((c, i) => {
    const div = document.createElement("div");
    div.className = "pending-item";
    const meta = [c.edad, c.sexo, c.cedula].filter(Boolean).join(" · ");
    div.innerHTML =
      '<div class="p-info"><div class="p-name">' + esc(c.nombreCompleto) + "</div>" +
      '<div class="p-meta">' + esc(meta) + "</div></div>" +
      '<button class="remove" type="button" data-i="' + i + '">' + t("eliminar") + "</button>";
    list.appendChild(div);
  });
  list.querySelectorAll(".remove").forEach((btn) => {
    btn.addEventListener("click", () => {
      pendingCasos.splice(Number(btn.dataset.i), 1);
      renderPending();
    });
  });
}

els.addPersonBtn.addEventListener("click", () => {
  clearInvalid(els.morbForm);
  const required = [[mf.fecha], [mf.nombre], [mf.cedula], [mf.diagnostico]];
  let bad = false;
  for (const [input] of required) {
    if (!input.value.trim()) { markInvalid(input); bad = true; }
  }
  if (bad) { msg(t("msgs.marca_rojo"), "error"); return; }
  pendingCasos.push(readCaso());
  renderPending();
  els.morbForm.reset();
  mf.fecha.value = new Date().toISOString().slice(0, 10);
  mf.nombre.focus();
});

function msg(text, type) {
  els.msgPanel.textContent = text;
  els.msgPanel.className = "msg " + (type || "ok");
  clearTimeout(msgTimer);
  msgTimer = setTimeout(() => { els.msgPanel.classList.add("hidden"); }, 3500);
}

function userFullName(u) {
  return (u && u.nombre_completo) || (u && u.nombre + " " + u.apellido) || "";
}

function showIntro() {
  els.authPanel.classList.remove("hidden");
  els.appPanel.classList.add("hidden");
  els.adminPanel.classList.add("hidden");
}

function showApp() {
  els.authPanel.classList.add("hidden");
  els.appPanel.classList.remove("hidden");
}

function setTab(tab) {
  els.tabRegister.classList.toggle("active", tab === "register");
  els.tabLogin.classList.toggle("active", tab === "login");
  els.registerForm.classList.toggle("hidden", tab !== "register");
  els.loginForm.classList.toggle("hidden", tab !== "login");
}

function clearInvalid(form) {
  form.querySelectorAll(".invalid").forEach((w) => w.classList.remove("invalid"));
}

function markInvalid(input) {
  (input.closest("label") || input).classList.add("invalid");
}

function validateEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

function validatePassword(pw) {
  if (typeof pw !== "string" || pw.length < 6) return false;
  const letters = (pw.match(/[a-zA-Z]/g) || []).length;
  const symbols = (pw.match(/[0-9@#$%&*!?_]/g) || []).length;
  return letters >= 5 && symbols >= 1;
}

async function api(path, { method = "GET", body, auth = false } = {}) {
  const headers = { "content-type": "application/json" };
  if (auth) headers.authorization = "Bearer " + token;
  const res = await fetch(path, { method, headers, body: body ? JSON.stringify(body) : undefined });
  return res.json();
}

function showSession(u, tkn) {
  currentUser = u;
  token = tkn;
  localStorage.setItem("ws_user", JSON.stringify(u));
  localStorage.setItem("ws_token", tkn);
  updateAdminVisibility();
  showApp();
  els.adminPanel.classList.add("hidden");
  els.morbPanel.classList.add("hidden");
  els.userGreeting.textContent = t("greeting") + userFullName(u);
}

async function loadCasos() {
  const data = await api("/api/morbilidad", { auth: true });
  if (data.ok) renderCasos(data.casos || []);
}

function renderMorbListHeader() {
  if (els.morbList.querySelector("h3")) {
    els.morbList.querySelector("h3").textContent = t("casos_title");
  }
}

function renderCasos(casos) {
  els.morbList.innerHTML = "";
  if (!casos.length) {
    els.morbList.insertAdjacentHTML("beforeend", "<p>" + t("casos_vacio") + "</p>");
    return;
  }
  const h = document.createElement("h3");
  h.textContent = t("casos_title");
  els.morbList.appendChild(h);
  casos.forEach((c) => {
    const div = document.createElement("div");
    div.className = "caso";
    const rows = [
      [t("f_fecha"), c.fecha],
      [t("f_nombre"), (c.nombre || "") + " " + (c.apellido || "")],
      [t("f_edad"), c.edad],
      [t("f_sexo"), c.sexo],
      [t("f_cedula"), c.cedula],
      [t("f_direccion"), c.direccion],
      [t("f_diagnostico"), c.diagnostico],
      [t("f_tratamiento"), c.tratamiento],
    ];
    div.innerHTML = rows.map(([l, v]) => `<div class="row"><span class="lbl">${l}:</span><span>${esc(v || "—")}</span></div>`).join("");
    els.morbList.appendChild(div);
  });
}

// ---------- Registro (2 pasos) ----------
els.regNextBtn.addEventListener("click", () => {
  clearInvalid(els.registerForm);
  let bad = false;
  if (!els.regNombre.value.trim()) { markInvalid(els.regNombre); bad = true; }
  if (!els.regApellido.value.trim()) { markInvalid(els.regApellido); bad = true; }
  if (!els.regCedula.value.trim()) { markInvalid(els.regCedula); bad = true; }
  const email = els.regCorreo.value.trim();
  if (!email) { markInvalid(els.regCorreo); bad = true; }
  else if (!validateEmail(email)) { markInvalid(els.regCorreo); bad = true; }
  if (bad) { msg(t("msgs.marca_rojo"), "error"); return; }
  els.regStep1.classList.add("hidden");
  els.regStep2.classList.remove("hidden");
  els.regPassword.focus();
});

els.regBackBtn.addEventListener("click", () => {
  els.regStep2.classList.add("hidden");
  els.regStep1.classList.remove("hidden");
});

els.registerForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  clearInvalid(els.registerForm);
  let bad = false;
  if (!validatePassword(els.regPassword.value)) { markInvalid(els.regPassword); bad = true; }
  if (els.regPassword.value !== els.regPassword2.value) { markInvalid(els.regPassword2); bad = true; }
  if (bad) { msg(t("msgs.password_invalida"), "error"); return; }

  const data = await api("/api/register", {
    method: "POST",
    body: {
      nombre: els.regNombre.value.trim(),
      apellido: els.regApellido.value.trim(),
      cedula: els.regCedula.value.trim(),
      correo: els.regCorreo.value.trim(),
      password: els.regPassword.value,
    },
  });

  if (!data.ok) { regBad(data); return; }
  showSession(data.usuario, data.token);
  msg(t("msgs.cuenta_creada"));
});

function regBad(data) {
  switch (data.error) {
    case "correo_registrado": markInvalid(els.regCorreo); msg(t("msgs.correo_registrado"), "error"); break;
    case "cedula_registrada": markInvalid(els.regCedula); msg(t("msgs.cedula_registrada"), "error"); break;
    case "correo_invalido": markInvalid(els.regCorreo); msg(t("msgs.correo_invalido"), "error"); break;
    case "correo_baneado": markInvalid(els.regCorreo); msg(t("msgs.correo_baneado"), "error"); break;
    case "password_invalida": markInvalid(els.regPassword); msg(t("msgs.password_invalida"), "error"); break;
    default: msg(t("msgs.error_general"), "error");
  }
}

// ---------- Login ----------
els.loginForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  clearInvalid(els.loginForm);
  let bad = false;
  const email = els.logCorreo.value.trim();
  if (!email) { markInvalid(els.logCorreo); bad = true; }
  else if (!validateEmail(email)) { markInvalid(els.logCorreo); bad = true; }
  if (!els.logPassword.value) { markInvalid(els.logPassword); bad = true; }
  if (bad) { msg(t("msgs.login_incompleto"), "error"); return; }

  const data = await api("/api/login", {
    method: "POST",
    body: { correo: email, password: els.logPassword.value },
  });

  if (!data.ok) {
    switch (data.error) {
      case "no_registrado": markInvalid(els.logCorreo); msg(t("msgs.no_registrado"), "error"); break;
      case "password_incorrecta": markInvalid(els.logPassword); msg(t("msgs.password_incorrecta"), "error"); break;
      case "correo_baneado": markInvalid(els.logCorreo); msg(t("msgs.correo_baneado"), "error"); break;
      default: msg(t("msgs.login_error"), "error");
    }
    return;
  }
  showSession(data.user, data.token);
  msg(t("msgs.sesion_iniciada"));
});

// ---------- Tabs ----------
els.tabRegister.addEventListener("click", () => setTab("register"));
els.tabLogin.addEventListener("click", () => setTab("login"));

// ---------- Show/hide password ----------
document.querySelectorAll(".pwd-toggle").forEach((btn) => {
  btn.addEventListener("click", () => {
    const input = document.getElementById(btn.dataset.target);
    const show = input.type === "password";
    input.type = show ? "text" : "password";
    btn.textContent = show ? "🙈" : "👁";
    btn.setAttribute("aria-label", show ? "Ocultar contraseña" : "Ver contraseña");
  });
});

// ---------- Logout ----------
els.logoutBtn.addEventListener("click", () => {
  token = "";
  currentUser = null;
  localStorage.removeItem("ws_token");
  localStorage.removeItem("ws_user");
  updateAdminVisibility();
  els.registerForm.reset();
  els.loginForm.reset();
  els.appPanel.classList.add("hidden");
  els.adminPanel.classList.add("hidden");
  setTab("register");
  els.regStep1.classList.remove("hidden");
  els.regStep2.classList.add("hidden");
  showIntro();
});

// ---------- Morbilidad ----------
els.morbBtn.addEventListener("click", () => {
  els.morbPanel.classList.toggle("hidden");
  if (!els.morbPanel.classList.contains("hidden")) {
    mf.fecha.value = mf.fecha.value || new Date().toISOString().slice(0, 10);
    loadCasos();
  }
});

els.morbForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  clearInvalid(els.morbForm);
  let bad = false;
  const required = [[mf.fecha], [mf.nombre], [mf.cedula], [mf.diagnostico]];
  for (const [input] of required) {
    if (!input.value.trim()) { markInvalid(input); bad = true; }
  }
  if (bad) { msg(t("msgs.marca_rojo"), "error"); return; }

  const pending = pendingCasos.slice();
  pending.push(readCaso());

  const data = await api("/api/morbilidad", { method: "POST", auth: true, body: pending });

  if (data.ok) {
    msg("" + pendingCasos.length + t("msgs.casos_guardados"));
    pendingCasos = [];
    renderPending();
    els.morbForm.reset();
    mf.fecha.value = new Date().toISOString().slice(0, 10);
    loadCasos();
  } else {
    msg(t("msgs.casos_error"), "error");
  }
});

// ---------- Init ----------
applyTheme();
applyLang();
if (currentUser && token) {
  showSession(currentUser, token);
} else {
  showIntro();
  setTab("register");
  updateAdminVisibility();
}