"use strict";
// The crystal in the header: cubic perovskite, ABO3, drawn from the stories.
// One story is one unit cell: B at the body center, six O at the face centers
// (the octahedron), A at the eight corners. Neighboring cells share their O and A.
const Crystal = (() => {
  const ORANGE = ["#ffab73", "#ff7d2e", "#ff5f05", "#cf4700", "#8f3000"];
  const BLUE = ["#d3e6fb", "#a5caf0", "#74abe2", "#3f7cc0", "#24528a"];
  const GOLD = ["#ffe7ad", "#ffd061", "#fcb316", "#cc8800", "#8c5c00"];
  const TONES = { materials: ORANGE, research: BLUE, foundation: GOLD };
  const A = ["#ffffff", "#dbe5f2", "#8fa3c2"], O = ["#ffffff", "#c3daf5", "#5f86b5"];
  const GHOST = "#48659a", WHITE = "#ffffff";

  // Where cell number n grows: layer after layer onto the three faces turned to
  // the reader, so a cell never moves and the newest are always on the outside.
  const spots = count => {
    const list = [];
    for (let m = 0; list.length < count; m++) {
      for (let y = 0; y < m; y++) for (let x = 0; x < m; x++) list.push([x, y, m]);
      for (let y = 0; y < m; y++) for (let z = 0; z <= m; z++) list.push([m, y, z]);
      for (let z = 0; z <= m; z++) for (let x = 0; x <= m; x++) list.push([x, m, z]);
    }
    return list.slice(0, count);
  };
  const OXYGEN = [[1, .5, .5], [0, .5, .5], [.5, 1, .5], [.5, 0, .5], [.5, .5, 1], [.5, .5, 0]];
  const CORNERS = [0, 1, 2, 3, 4, 5, 6, 7].map(i => [i & 1, i >> 1 & 1, i >> 2]);
  const EDGES = [];
  for (const p of CORNERS) for (let i = 0; i < 3; i++) if (!p[i]) EDGES.push([p, p.map((c, n) => n === i ? 1 : c)]);
  const FACES = [];
  for (const x of [1, -1]) for (const y of [1, -1]) for (const z of [1, -1]) {
    // One flat tone for each side of the solid; the light comes from the upper left.
    const tone = y > 0 ? (z > 0 ? (x < 0 ? 0 : 1) : (x > 0 ? 2 : 1)) : (z > 0 ? (x < 0 ? 2 : 3) : 4);
    FACES.push({ at: [x > 0 ? 0 : 1, y > 0 ? 2 : 3, z > 0 ? 4 : 5], normal: [x, y, z], tone });
  }
  const add = (p, q) => [p[0] + q[0], p[1] + q[1], p[2] + q[2]];

  // stories: oldest first. on.pick(i) when one is pointed at, on.go(i) when it is pressed.
  const start = (canvas, on) => {
    const pen = canvas.getContext("2d"), calm = matchMedia("(prefers-reduced-motion: reduce)");
    let cells = [], picked = -1, from = -1, lift = 0, width = 0, height = 0, visible = true, frame = 0, last = 0, clock = 0;
    let lean = [0, 0], aim = [0, 0], hits = [];

    const project = (yaw, pitch, middle, unit, cx, cy) => {
      const [cy1, sy1, cp, sp] = [Math.cos(yaw), Math.sin(yaw), Math.cos(pitch), Math.sin(pitch)];
      const f = p => {
        const x = p[0] - middle[0], y = p[1] - middle[1], z = p[2] - middle[2];
        const near = x * sy1 + z * cy1, depth = y * sp + near * cp, k = f.far / (f.far - depth);
        return { x: cx + (x * cy1 - z * sy1) * unit * k, y: cy - (y * cp - near * sp) * unit * k, depth, k };
      };
      f.faces = n => n[1] * sp + (n[0] * sy1 + n[2] * cy1) * cp;
      return f;
    };
    const ball = (p, r, [light, mid, dark]) => {
      for (const [k, dx, c] of [[1, 0, dark], [.8, .13, mid], [.34, .32, light]]) {
        pen.fillStyle = c;
        pen.beginPath();
        pen.arc(p.x - r * dx, p.y - r * dx, r * k, 0, 7);
        pen.fill();
      }
    };
    const path = points => {
      pen.beginPath();
      points.forEach((p, i) => i ? pen.lineTo(p.x, p.y) : pen.moveTo(p.x, p.y));
    };
    const line = (p, q, w, c) => {
      pen.strokeStyle = c; pen.lineWidth = w; pen.lineCap = "round";
      path([p, q]); pen.stroke();
    };
    const bare = (o, w, c) => {
      pen.beginPath();
      for (let i = 0; i < 6; i++) for (let j = i + 1; j < 6; j++) if (i >> 1 !== j >> 1) { pen.moveTo(o[i].x, o[i].y); pen.lineTo(o[j].x, o[j].y); }
      pen.strokeStyle = c; pen.lineWidth = w; pen.stroke();
    };
    // A new story: white edges on the sides that can be seen.
    const rim = (o, f) => {
      pen.strokeStyle = WHITE; pen.lineWidth = 2; pen.lineJoin = "round";
      for (const face of FACES) if (f.faces(face.normal) > 0) { path(face.at.map(i => o[i])); pen.closePath(); pen.stroke(); }
    };
    // Clear enough to see B at the center, as in a model made of colored glass.
    const clear = (o, f, tones, b, unit) => {
      for (const far of [true, false]) {
        for (const face of FACES) if (f.faces(face.normal) > 0 !== far) {
          path(face.at.map(i => o[i])); pen.closePath();
          pen.globalAlpha = far ? .92 : .6;
          pen.fillStyle = tones[far ? (face.tone > 3 ? 4 : 3) : face.tone];
          pen.fill();
          pen.globalAlpha = far ? .25 : .9;
          pen.strokeStyle = tones[0]; pen.lineWidth = far ? .8 : 1.1; pen.lineJoin = "round";
          pen.stroke();
        }
        pen.globalAlpha = 1;
        if (far) ball(b, unit * .15 * b.k, [WHITE, tones[1], tones[3]]);
      }
    };
    // The inside of a cell: its far sides, then B with its six bonds to O.
    const open = (cell, f, unit, tones) => {
      const o = OXYGEN.map(v => f(add(cell, v))), b = f(add(cell, [.5, .5, .5]));
      for (const face of FACES) if (f.faces(face.normal) <= 0) {
        path(face.at.map(i => o[i])); pen.closePath();
        pen.fillStyle = pen.strokeStyle = tones[face.tone > 3 ? 4 : 3]; pen.lineWidth = .7; pen.fill(); pen.stroke();
      }
      const near = [...o].sort((p, q) => p.depth - q.depth);
      const atom = p => { line(b, p, unit * .028, tones[0]); ball(p, unit * .085 * p.k, O); };
      near.filter(p => p.depth < b.depth).forEach(atom);
      ball(b, unit * .17, [WHITE, tones[1], tones[2]]);
      bare(o, 2, tones[0]);
      near.filter(p => p.depth >= b.depth).forEach(atom);
    };

    // How much room the block takes, seen from the middle of its slow turn.
    let frameOf = null;
    const measure = () => {
      const size = [0, 1, 2].map(i => cells.reduce((m, c) => Math.max(m, c.at[i]), 0) + 1), middle = size.map(v => v / 2);
      const f = project(.42, .33, middle, 1, 0, 0), reach = Math.hypot(...size) / 2 + .2;
      f.far = reach * 7;
      let [l, r, t, b] = [9e9, -9e9, 9e9, -9e9];
      for (const c of cells) for (const v of CORNERS) {
        const p = f(add(c.at, v));
        l = Math.min(l, p.x); r = Math.max(r, p.x); t = Math.min(t, p.y); b = Math.max(b, p.y);
      }
      frameOf = { middle, reach, box: { w: r - l, h: b - t, x: (l + r) / 2, y: (t + b) / 2 } };
    };

    const draw = () => {
      pen.clearRect(0, 0, width, height);
      hits = [];
      if (!cells.length) return;
      const yaw = .42 + Math.sin(clock / 5) * .08 + lean[0] * .12, pitch = .33 + Math.sin(clock / 7) * .03 + lean[1] * .07;
      const { middle, reach, box } = frameOf;
      const unit = Math.min(height * .94 / (box.h + .4), width * .96 / (box.w + .5), height * .34);
      const f = project(yaw, pitch, middle, unit, width * .5 - box.x * unit, height * .5 - box.y * unit);
      f.far = reach * 7;

      const taken = new Set(cells.filter(c => c.on).map(c => c.at.join())), many = cells.length > 600 ? 1 : 2;
      const hidden = ([x, y, z]) => taken.has([x + many, y, z].join()) && taken.has([x, y + many, z].join()) && taken.has([x, y, z + many].join());
      const parts = [], atoms = new Map(), edges = new Map();
      cells.forEach((c, i) => {
        const inside = hidden(c.at);
        if (inside && i !== picked) return;
        const out = i === picked ? lift * .32 : 0, at = add(c.at, [out, out, out]);
        const b = f(add(at, [.5, .5, .5]));
        parts.push({ depth: inside ? 1e9 : b.depth, c, at, i });
        if (inside) return;
        hits.push({ i, on: c.on, ...f(add(c.at, [.5, .5, .5])), r: unit * .4 });
        if (!c.on) return;
        for (const [v, w] of EDGES) { const p = add(c.at, v), q = add(c.at, w); edges.set(p + "|" + q, [p, q]); }
        CORNERS.forEach(v => { const p = add(c.at, v); atoms.set(p.join(), { p, r: .115, tones: A, near: 0 }); });
        if (i === picked) return;
        OXYGEN.forEach(v => { const p = add(c.at, v); atoms.set(p.join(), { p, r: .075, tones: O, near: .1 }); });
      });
      for (const [p, q] of edges.values()) { const a = f(p.map((v, i) => v + (q[i] - v) * .115)), b = f(q.map((v, i) => v + (p[i] - v) * .115)); parts.push({ depth: (a.depth + b.depth) / 2, edge: [a, b] }); }
      for (const a of atoms.values()) { const p = f(a.p); parts.push({ depth: p.depth + a.near, ball: p, r: a.r * unit * p.k, tones: a.tones }); }
      parts.sort((p, q) => p.depth - q.depth);
      for (const p of parts) {
        if (p.edge) { line(...p.edge, 1.3, "#7f98c0"); continue; }
        if (p.ball) { ball(p.ball, p.r, p.tones); continue; }
        const tones = TONES[p.c.topic] || BLUE;
        if (p.i === picked) {
          open(p.at, f, unit, tones);
          if (p.c.fresh) rim(OXYGEN.map(v => f(add(p.at, v))), f);
        }
        else if (p.c.on) {
          const o = OXYGEN.map(v => f(add(p.at, v)));
          clear(o, f, tones, f(add(p.at, [.5, .5, .5])), unit);
          if (p.c.fresh) rim(o, f);
        }
        else bare(OXYGEN.map(v => f(add(p.at, v))), 1, GHOST);
      }
      hits.sort((p, q) => q.on - p.on || q.depth - p.depth);
    };

    const tick = time => {
      frame = 0;
      if (!visible) return;
      if (time - last > 30) {
        const step = Math.min(.1, (time - last) / 1000);
        last = time;
        if (!calm.matches) clock += step;
        lift += (1 - lift) * (calm.matches ? 1 : .2);
        lean = lean.map((v, i) => v + ((calm.matches ? 0 : aim[i]) - v) * .1);
        draw();
      }
      if (!calm.matches || lift < .99) frame = requestAnimationFrame(tick);
    };
    const wake = () => { if (!frame) frame = requestAnimationFrame(tick); };
    const pick = (i, tell = true) => {
      if (i === picked || !cells[i]) return;
      picked = i; lift = 0; wake();
      if (tell) on.pick(i);
    };
    const under = e => {
      const box = canvas.getBoundingClientRect(), x = e.clientX - box.left, y = e.clientY - box.top;
      const hit = hits.find(h => Math.abs(h.x - x) + Math.abs(h.y - y) < h.r * 1.25);
      return hit ? hit.i : -1;
    };

    new ResizeObserver(() => {
      const sharp = Math.min(2, devicePixelRatio || 1);
      width = canvas.clientWidth; height = canvas.clientHeight;
      canvas.width = width * sharp; canvas.height = height * sharp;
      pen.setTransform(sharp, 0, 0, sharp, 0, 0);
      draw();
    }).observe(canvas);
    new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; if (visible) wake(); }).observe(canvas);
    calm.addEventListener("change", wake);
    canvas.addEventListener("pointermove", e => {
      const box = canvas.getBoundingClientRect();
      aim = [(e.clientX - box.left) / box.width * 2 - 1, (e.clientY - box.top) / box.height * 2 - 1];
      const i = under(e);
      if (i >= 0 && e.pointerType !== "touch") pick(i);
    });
    canvas.addEventListener("pointerleave", () => { aim = [0, 0]; });
    canvas.addEventListener("click", e => {
      const i = under(e);
      if (i < 0) return;
      // A mouse has already chosen by pointing. A thumb chooses first, then goes.
      if (i === picked) on.go(i); else pick(i);
    });
    canvas.addEventListener("keydown", e => {
      const way = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 }[e.key];
      if (e.key === "Enter") on.go(picked < 0 ? from : picked);
      if (!way) return;
      e.preventDefault();
      for (let i = (picked < 0 ? from : picked) + way; cells[i]; i += way) if (cells[i].on) return pick(i);
    });
    if (document.fonts) document.fonts.ready.then(draw);

    return {
      // first: the story the keys start from
      show(list, first) {
        const at = spots(list.length);
        cells = list.map((c, i) => ({ ...c, at: at[i] }));
        picked = -1; from = first;
        measure();
        wake();
        draw();
      },
      pick,
    };
  };
  return { start, spots, OXYGEN, CORNERS };
})();