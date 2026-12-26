export const newGame = () => ({
  phase: "lobby",
  players: [],
  turn: 0,
  played: false,
  action: false,
  log: [],
});
export const kind = (c) =>
  /^DECK BOX/i.test(c[6]) ? "box" : /^ACCESSORY/i.test(c[6]) ? "acc" : "single";
export const allowed = (c) =>
  /^(Starter|Core|Expansion|Premium|Master|Bronze Promo|Silver Promo|Gold Promo|Pro Player)$/.test(
    c[2],
  );
export function view(g, id) {
  const copy = structuredClone(g);
  copy.players.forEach((p, i) => {
    if (i !== id) {
      p.deck = [];
      p.hand = [];
    }
  });
  return copy;
}
function check(ok) {
  if (!ok) throw Error("!Jogada inválida neste momento");
}
export function step(g, id, a, v, d) {
  const ps = g.players,
    p = ps[id],
    host = id === 0;
  const log = (s) => (g.log = [s, ...g.log].slice(0, 12));
  if (g.phase === "lobby") {
    if (a === "start") {
      check(host && ps.every((x) => x.ready));
      for (let x of ps) {
        x.hand = x.deck.filter((i) => kind(d[i]) === "single");
        x.board = x.deck
          .filter((i) => kind(d[i]) !== "single")
          .map((i) => ({ i, down: false, mod: 0 }));
      }
      g.phase = "play";
      return;
    }
    if (a === "ready") {
      check(p.deck.some((i) => kind(d[i]) === "single"));
      p.ready = !p.ready;
      return;
    }
    check(!p.ready);
    if (a === "preset")
      p.deck = d.flatMap((c, i) =>
        c[2] === "Starter" && c[1] === v ? [i] : [],
      );
    else if (a === "add") {
      check(
        Number.isInteger(v) && d[v] && allowed(d[v]) && !p.deck.includes(v),
      );
      p.deck.push(v);
    } else if (a === "remove") p.deck = p.deck.filter((i) => i !== v);
    else throw Error("!Comando inválido");
    for (const [k, n] of Object.entries({ single: 8, acc: 2, box: 1 }))
      check(p.deck.filter((i) => kind(d[i]) === k).length <= n);
    return;
  }
  if (a === "reset" && host) {
    Object.assign(g, newGame(), {
      players: ps.map((x) => ({
        ...x,
        rp: 0,
        hand: [],
        board: [],
        ready: false,
      })),
    });
    return;
  }
  if (a === "rp") {
    check(Number.isInteger(v) && Math.abs(v) <= 999);
    p.rp = Math.max(0, p.rp + v);
    log(p.name + " · " + p.rp + " RP");
    return;
  }
  const slot = p.board[v];
  if (["flip", "plus", "minus"].includes(a)) {
    check(Number.isInteger(v) && slot);
    if (a === "flip") slot.down = !slot.down;
    else slot.mod += a === "plus" ? 1 : -1;
    log(
      p.name +
        " · " +
        d[slot.i][0] +
        " · " +
        { flip: "virou", plus: "+1 ★", minus: "−1 ★" }[a],
    );
    return;
  }
  check(g.phase === "play" && id === g.turn);
  if (a === "play") {
    check(!g.played && p.hand.includes(v));
    p.hand.splice(p.hand.indexOf(v), 1);
    p.board.push({ i: v, down: false, mod: 0 });
    g.played = true;
    log(p.name + " jogou " + d[v][0]);
    return;
  }
  if (a === "action") {
    check(!g.action && slot && !slot.down && /Action:/i.test(d[slot.i][6]));
    slot.down = true;
    g.action = true;
    log(p.name + " ativou " + d[slot.i][0]);
    return;
  }
  check(a === "end" && g.played);
  g.played = g.action = false;
  for (let n = 1; n <= ps.length; n++) {
    const i = (id + n) % ps.length,
      x = ps[i];
    if (
      x.hand.length &&
      x.board.filter((b) => kind(d[b.i]) === "single").length < 6
    ) {
      g.turn = i;
      return;
    }
  }
  g.phase = "score";
}
