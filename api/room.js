import { get, put } from "@vercel/blob";
import { randomBytes } from "node:crypto";
import { step, newGame, view } from "../rules.js";
export default async function handler(req, res) {
  res.setHeader("Cache-Control", "private, no-store");
  if (req.method === "GET")
    return res.json({ connected: !!process.env.BLOB_READ_WRITE_TOKEN });
  const fail = (error, status = 400) => res.status(status).json({ error });
  if (
    req.method !== "POST" ||
    !req.headers["content-type"]?.startsWith("application/json")
  )
    return fail("Use POST JSON.");
  const { a, v, token, rev, name } = req.body;
  if (!/^[a-f0-9-]{36}$/.test(String(token)) || typeof token !== "string")
    return fail("Sessão inválida");
  if (!process.env.BLOB_READ_WRITE_TOKEN)
    return fail("Armazenamento não conectado", 503);
  const create = a === "create",
    code = create
      ? randomBytes(4).toString("hex").toUpperCase()
      : String(req.body.code);
  if (!/^[A-F0-9]{8}$/.test(code))
    return fail("Confira o código de 8 caracteres");
  const path = "rooms/" + code + ".json";
  try {
    let db = req.body.db;
    const catalog = "catalog/" + code + ".json";
    let room, etag;
    if (create) room = { g: newGame(), keys: [], history: [], rev: 0 };
    else {
      const r = await get(path, { access: "private", useCache: false });
      if (!r?.stream) return fail("Sala não encontrada", 404);
      room = await new Response(r.stream).json();
      etag = r.blob.etag;
    }
    if (create) {
      if (
        !name ||
        !Array.isArray(db) ||
        db.length > 2500 ||
        !db.length ||
        !db.every(
          (c) =>
            Array.isArray(c) &&
            c.length === 9 &&
            c.every((x) => typeof x === "string" && x.length <= 4096),
        )
      )
        return fail("Catálogo inválido ou nome vazio");
      await put(catalog, JSON.stringify(db), {
        access: "private",
        addRandomSuffix: false,
        ttlDays: 2,
      });
    } else if (a !== "sync" && a !== "undo") {
      const file = await get(catalog, { access: "private", useCache: false });
      if (!file?.stream) return fail("Catálogo expirado");
      db = await new Response(file.stream).json();
    }
    let id = room.keys.indexOf(token),
      changed = false;
    if ((create || a === "join") && id < 0) {
      if (room.g.phase !== "lobby" || room.keys.length >= 5)
        return fail("Sala cheia ou em jogo");
      const label = String(name || "")
        .trim()
        .slice(0, 18);
      if (!label) return fail("Informe seu nome");
      id = room.keys.push(token) - 1;
      room.g.players.push({
        name: label,
        deck: [],
        ready: false,
        rp: 0,
        board: [],
        hand: [],
      });
      room.history = [];
      changed = true;
    }
    if (id < 0) return fail("Entre na sala", 403);
    if (!create && !["join", "sync"].includes(a)) {
      if (rev !== room.rev)
        return fail("Mesa atualizada. Tente novamente.", 409);
      if (a === "undo") {
        if (id !== 0 || !room.history.length)
          return fail("Sem jogada para voltar");
        room.g = room.history.pop();
      } else {
        const old = structuredClone(room.g);
        step(room.g, id, a, v, db);
        if (old.phase !== "lobby" || a === "start")
          room.history = room.history.slice(-11).concat(old);
      }
      changed = true;
    }
    if (changed) {
      room.rev++;
      await put(path, JSON.stringify(room), {
        access: "private",
        addRandomSuffix: false,
        contentType: "application/json",
        ttlDays: 2,
        ...(etag ? { allowOverwrite: true, ifMatch: etag } : {}),
      });
    }
    return res.json({
      code,
      id,
      rev: room.rev,
      g: view(room.g, id),
      db: create || a === "join" ? db : undefined,
      undo: !!room.history.length,
    });
  } catch (e) {
    if (e.message.startsWith("!")) return fail(e.message.slice(1));
    console.error(e.name, e.message.slice(0, 140));
    return fail("Falha ao sincronizar. Atualize a mesa.", 409);
  }
}
