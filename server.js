const PEPPER = "ws-sys-salud-2026";
const ADMIN_EMAIL = "josemariamaiquetia@gmail.com";

async function hash(value) {
  const data = new TextEncoder().encode(PEPPER + value);
  const buf = await crypto.subtle.digest("SHA-256", data);
  return Array.from(new Uint8Array(buf))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

function passwordValid(password) {
  if (typeof password !== "string" || password.length < 6) return false;
  const letters = (password.match(/[a-zA-Z]/g) || []).length;
  const symbols = (password.match(/[0-9@#$%&*!?_]/g) || []).length;
  return letters >= 5 && symbols >= 1;
}

function emailValid(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

export default {
  async fetch(request, env) {
    await env.DB.exec(
      "CREATE TABLE IF NOT EXISTS usuarios (id INTEGER PRIMARY KEY AUTOINCREMENT, nombre TEXT, apellido TEXT, cedula TEXT UNIQUE, correo TEXT UNIQUE, password_hash TEXT)"
    );
    await env.DB.exec(
      "CREATE TABLE IF NOT EXISTS sesiones (token TEXT PRIMARY KEY, usuario_id INTEGER)"
    );
    await env.DB.exec(
      "CREATE TABLE IF NOT EXISTS morbilidad (id INTEGER PRIMARY KEY AUTOINCREMENT, usuario_id INTEGER, fecha TEXT, nombre TEXT, apellido TEXT, edad TEXT, sexo TEXT, cedula TEXT, direccion TEXT, diagnostico TEXT, tratamiento TEXT)"
    );
    await env.DB.exec(
      "CREATE TABLE IF NOT EXISTS baneados (correo TEXT PRIMARY KEY, fecha TEXT)"
    );

    const url = new URL(request.url);
    const method = request.method;

    async function sesionFromReq() {
      const auth = request.headers.get("authorization");
      const token = (auth || "").replace("Bearer ", "");
      return env.DB
        .prepare(
          "SELECT s.usuario_id AS id, u.nombre, u.apellido, u.correo, u.cedula FROM sesiones s JOIN usuarios u ON u.id = s.usuario_id WHERE s.token = ?"
        )
        .bind(token)
        .first();
    }

    async function correoBaneado(email) {
      const row = await env.DB
        .prepare("SELECT correo FROM baneados WHERE correo = ?")
        .bind(email)
        .first();
      return !!row;
    }

    async function esAdmin() {
      const s = await sesionFromReq();
      return !!(s && String(s.correo).toLowerCase() === ADMIN_EMAIL);
    }

    if (method === "POST" && url.pathname === "/api/register") {
      const body = await request.json();
      const nombre = String(body.nombre || "").trim();
      const apellido = String(body.apellido || "").trim();
      const cedula = String(body.cedula || "").trim();
      const email = String(body.correo || "").trim().toLowerCase();
      const password = body.password;

      if (!nombre || !apellido || !cedula || !email) {
        return Response.json({ ok: false, error: "incompleto" }, { status: 400 });
      }
      if (!emailValid(email)) {
        return Response.json({ ok: false, error: "correo_invalido" }, { status: 400 });
      }
      if (await correoBaneado(email)) {
        return Response.json({ ok: false, error: "correo_baneado" }, { status: 403 });
      }
      const dup = await env.DB.prepare("SELECT id FROM usuarios WHERE correo = ?").bind(email).first();
      if (dup) {
        return Response.json({ ok: false, error: "correo_registrado" }, { status: 400 });
      }
      const dupC = await env.DB.prepare("SELECT id FROM usuarios WHERE cedula = ?").bind(cedula).first();
      if (dupC) {
        return Response.json({ ok: false, error: "cedula_registrada" }, { status: 400 });
      }
      if (!passwordValid(password)) {
        return Response.json({ ok: false, error: "password_invalida" }, { status: 400 });
      }

      const passwordHash = await hash(password);
      const name = nombre + " " + apellido;
      const data = await env.DB
        .prepare("INSERT INTO usuarios (nombre, apellido, cedula, correo, password_hash) VALUES (?, ?, ?, ?, ?)")
        .bind(nombre, apellido, cedula, email, passwordHash)
        .run();
      const userId = data.meta.last_row_id;

      const token = (await hash(userId + ":" + Math.random() + ":" + Date.now())).slice(0, 32);
      await env.DB.prepare("INSERT INTO sesiones (token, usuario_id) VALUES (?, ?)").bind(token, userId).run();

      return Response.json({ ok: true, token, usuario: { id: userId, nombre, apellido, correo: email, nombre_completo: name } });
    }

    if (method === "POST" && url.pathname === "/api/login") {
      const body = await request.json();
      const email = String(body.correo || "").trim().toLowerCase();
      const password = body.password;

      if (await correoBaneado(email)) {
        return Response.json({ ok: false, error: "correo_baneado" }, { status: 403 });
      }
      const row = await env.DB.prepare("SELECT * FROM usuarios WHERE correo = ?").bind(email).first();
      if (!row) {
        return Response.json({ ok: false, error: "no_registrado" }, { status: 400 });
      }
      const ph = await hash(password);
      if (ph !== row.password_hash) {
        return Response.json({ ok: false, error: "password_incorrecta" }, { status: 400 });
      }
      const t = (await hash(email + ":" + Math.random() + ":" + Date.now())).slice(0, 32);
      await env.DB.prepare("INSERT INTO sesiones (token, usuario_id) VALUES (?, ?)").bind(t, row.id).run();
      return Response.json({ ok: true, token: t, user: { id: row.id, nombre: row.nombre, apellido: row.apellido, correo: row.correo } });
    }

    // ---- Administración (requiere sesión) ----

    if (method === "GET" && url.pathname === "/api/usuarios") {
      if (!(await esAdmin())) return Response.json({ ok: false, error: "no_admin" }, { status: 403 });
      const { results } = await env.DB
        .prepare("SELECT id, nombre, apellido, cedula, correo FROM usuarios ORDER BY id DESC")
        .all();
      return Response.json({ ok: true, usuarios: results });
    }

    if (method === "GET" && url.pathname === "/api/baneados") {
      if (!(await esAdmin())) return Response.json({ ok: false, error: "no_admin" }, { status: 403 });
      const { results } = await env.DB.prepare("SELECT correo FROM baneados ORDER BY fecha DESC").all();
      return Response.json({ ok: true, baneados: results.map((r) => r.correo) });
    }

    if (method === "POST" && url.pathname === "/api/usuarios") {
      if (!(await esAdmin())) return Response.json({ ok: false, error: "no_admin" }, { status: 403 });
      const body = await request.json();
      const nombre = String(body.nombre || "").trim();
      const apellido = String(body.apellido || "").trim();
      const cedula = String(body.cedula || "").trim();
      const email = String(body.correo || "").trim().toLowerCase();
      const password = body.password;

      if (!nombre || !apellido || !cedula || !email) {
        return Response.json({ ok: false, error: "incompleto" }, { status: 400 });
      }
      if (!emailValid(email)) {
        return Response.json({ ok: false, error: "correo_invalido" }, { status: 400 });
      }
      if (await correoBaneado(email)) {
        return Response.json({ ok: false, error: "correo_baneado" }, { status: 400 });
      }
      const dup = await env.DB.prepare("SELECT id FROM usuarios WHERE correo = ?").bind(email).first();
      if (dup) return Response.json({ ok: false, error: "correo_registrado" }, { status: 400 });
      const dupC = await env.DB.prepare("SELECT id FROM usuarios WHERE cedula = ?").bind(cedula).first();
      if (dupC) return Response.json({ ok: false, error: "cedula_registrada" }, { status: 400 });
      if (!passwordValid(password)) {
        return Response.json({ ok: false, error: "password_invalida" }, { status: 400 });
      }

      const passwordHash = await hash(password);
      const name = nombre + " " + apellido;
      const data = await env.DB
        .prepare("INSERT INTO usuarios (nombre, apellido, cedula, correo, password_hash) VALUES (?, ?, ?, ?, ?)")
        .bind(nombre, apellido, cedula, email, passwordHash)
        .run();

      return Response.json({ ok: true, usuario: { id: data.meta.last_row_id, nombre, apellido, correo: email, nombre_completo: name } });
    }

    if (method === "POST" && url.pathname === "/api/baneados") {
      if (!(await esAdmin())) return Response.json({ ok: false, error: "no_admin" }, { status: 403 });
      const body = await request.json();
      const email = String(body.correo || "").trim().toLowerCase();
      if (!email) return Response.json({ ok: false, error: "incompleto" }, { status: 400 });
      if (!emailValid(email)) return Response.json({ ok: false, error: "correo_invalido" }, { status: 400 });
      await env.DB
        .prepare("INSERT INTO baneados (correo, fecha) VALUES (?, ?) ON CONFLICT(correo) DO NOTHING")
        .bind(email, new Date().toISOString())
        .run();
      await env.DB.prepare("DELETE FROM sesiones WHERE usuario_id = (SELECT id FROM usuarios WHERE correo = ?)").bind(email).run();
      return Response.json({ ok: true });
    }

    if (method === "DELETE" && url.pathname === "/api/usuarios") {
      if (!(await esAdmin())) return Response.json({ ok: false, error: "no_admin" }, { status: 403 });
      const body = await request.json();
      const id = Number(body.id);
      if (!id) return Response.json({ ok: false, error: "incompleto" }, { status: 400 });
      const row = await env.DB.prepare("SELECT id FROM usuarios WHERE id = ?").bind(id).first();
      if (!row) return Response.json({ ok: false, error: "no_encontrado" }, { status: 404 });
      await env.DB.prepare("DELETE FROM usuarios WHERE id = ?").bind(id).run();
      await env.DB.prepare("DELETE FROM sesiones WHERE usuario_id = ?").bind(id).run();
      await env.DB.prepare("DELETE FROM morbilidad WHERE usuario_id = ?").bind(id).run();
      return Response.json({ ok: true });
    }

    if (method === "POST" && url.pathname === "/api/morbilidad") {
      const sesion = await sesionFromReq();
      if (!sesion) return Response.json({ ok: false, error: "no_autorizado" }, { status: 401 });
      const body = await request.json();
      const casos = Array.isArray(body) ? body : (Array.isArray(body.casos) ? body.casos : [body]);
      const stmt = env.DB.prepare(
        "INSERT INTO morbilidad (usuario_id, fecha, nombre, apellido, edad, sexo, cedula, direccion, diagnostico, tratamiento) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)"
      );
      for (const c of casos) {
        const parts = String(c.nombreCompleto || c.nombre || "").trim().split(/\s+/);
        const nombre = parts[0] || "";
        const apellido = parts.slice(1).join(" ");
        await stmt
          .bind(
            sesion.id,
            String(c.fecha || ""),
            nombre,
            apellido,
            String(c.edad || ""),
            String(c.sexo || ""),
            String(c.cedula || ""),
            String(c.direccion || ""),
            String(c.diagnostico || ""),
            String(c.tratamiento || "")
          )
          .run();
      }
      return Response.json({ ok: true });
    }

    if (method === "GET" && url.pathname === "/api/morbilidad") {
      const sesion = await sesionFromReq();
      if (!sesion) return Response.json({ ok: false, error: "no_autorizado" }, { status: 401 });
      const { results } = await env.DB
        .prepare("SELECT fecha, nombre, apellido, edad, sexo, cedula, direccion, diagnostico, tratamiento FROM morbilidad WHERE usuario_id = ? ORDER BY id DESC")
        .bind(sesion.id)
        .all();
      return Response.json({ ok: true, casos: results });
    }

    return new Response("Not found", { status: 404 });
  },
};