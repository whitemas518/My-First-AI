/* ============================================================
   ml.js — small, readable machine-learning toolkit that runs
   entirely in the browser (no server, no external library).
   Everything the site trains is trained here, for real.
   ============================================================ */
(function (G) {
  const ML = {};

  // ---------- randomness (seeded, so runs are reproducible) ----------
  ML.rng = function (seed) {
    let a = (seed >>> 0) || 1;
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  };
  ML.randn = function (r) {
    let u = 0; while (u === 0) u = r();
    const v = r();
    return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
  };
  ML.shuffle = function (arr, r) {
    for (let i = arr.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [arr[i], arr[j]] = [arr[j], arr[i]]; }
    return arr;
  };
  ML.sigmoid = z => 1 / (1 + Math.exp(-z));
  ML.softmax = function (z) {
    const m = Math.max(...z); const e = z.map(v => Math.exp(v - m)); const s = e.reduce((a, b) => a + b, 0);
    return e.map(v => v / s);
  };
  ML.clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  ML.mean = a => a.reduce((s, v) => s + v, 0) / (a.length || 1);

  // ---------- activations ----------
  const ACT = {
    relu: { f: z => (z > 0 ? z : 0), d: (z, a) => (z > 0 ? 1 : 0) },
    tanh: { f: z => Math.tanh(z), d: (z, a) => 1 - a * a },
    sigmoid: { f: z => ML.sigmoid(z), d: (z, a) => a * (1 - a) },
    linear: { f: z => z, d: () => 1 }
  };
  ML.ACT = ACT;

  /* ---------- Multi-layer perceptron ----------
     sizes: [in, h1, ..., out]
     out:   'softmax' (classification, cross-entropy)
            'sigmoid' (binary, binary cross-entropy)
            'linear'  (regression / Q-values, mean squared error; NaN targets are ignored)
     With no hidden layer and softmax output this is exactly
     multinomial logistic regression.                                */
  class MLP {
    constructor(sizes, opt = {}) {
      this.sizes = sizes.slice();
      this.act = opt.act || 'relu';
      this.out = opt.out || 'softmax';
      this.optim = opt.optim || 'adam';
      const r = ML.rng(opt.seed || 1);
      this.W = []; this.b = [];
      for (let l = 0; l < sizes.length - 1; l++) {
        const nin = sizes[l], nout = sizes[l + 1];
        const scale = opt.initScale != null ? opt.initScale : (this.act === 'relu' && l < sizes.length - 2 ? Math.sqrt(2 / nin) : Math.sqrt(1 / nin));
        const W = []; for (let o = 0; o < nout; o++) { const row = []; for (let i = 0; i < nin; i++) row.push(ML.randn(r) * scale); W.push(row); }
        this.W.push(W); this.b.push(new Array(nout).fill(0));
      }
      this.t = 0; this.m = null; this.v = null;
    }
    paramCount() { let n = 0; for (let l = 0; l < this.W.length; l++) n += this.W[l].length * (this.W[l][0].length + 1); return n; }
    clone() { const c = new MLP(this.sizes, { act: this.act, out: this.out, optim: this.optim }); c.copyFrom(this); return c; }
    copyFrom(o) { this.W = o.W.map(W => W.map(r => r.slice())); this.b = o.b.map(b => b.slice()); }
    // returns {zs, as}: pre-activations and activations of every layer (as[0] = input)
    forward(x) {
      const zs = [], as = [x];
      let a = x;
      for (let l = 0; l < this.W.length; l++) {
        const W = this.W[l], b = this.b[l], z = new Array(W.length);
        for (let o = 0; o < W.length; o++) { let s = b[o]; const row = W[o]; for (let i = 0; i < row.length; i++) s += row[i] * a[i]; z[o] = s; }
        let na;
        const last = l === this.W.length - 1;
        if (!last) na = z.map(v => ACT[this.act].f(v));
        else if (this.out === 'softmax') na = ML.softmax(z);
        else if (this.out === 'sigmoid') na = z.map(ML.sigmoid);
        else na = z.slice();
        zs.push(z); as.push(na); a = na;
      }
      return { zs, as };
    }
    predict(x) { const f = this.forward(x); return f.as[f.as.length - 1]; }
    lossOf(p, y) {
      if (this.out === 'softmax') { let s = 0; for (let k = 0; k < y.length; k++) if (y[k] > 0) s -= y[k] * Math.log(Math.max(p[k], 1e-12)); return s; }
      if (this.out === 'sigmoid') { let s = 0; for (let k = 0; k < y.length; k++) { const q = ML.clamp(p[k], 1e-12, 1 - 1e-12); s -= y[k] * Math.log(q) + (1 - y[k]) * Math.log(1 - q); } return s; }
      let s = 0; for (let k = 0; k < y.length; k++) if (!Number.isNaN(y[k])) s += 0.5 * (p[k] - y[k]) ** 2; return s;
    }
    // gradients for one sample
    grad(x, y) {
      const { zs, as } = this.forward(x);
      const L = this.W.length;
      const p = as[L];
      let delta = p.map((v, k) => (Number.isNaN(y[k]) ? 0 : v - y[k])); // same form for softmax+CE, sigmoid+BCE, linear+MSE
      const gW = [], gb = [];
      for (let l = L - 1; l >= 0; l--) {
        const aPrev = as[l];
        gW[l] = delta.map(d => aPrev.map(a => d * a));
        gb[l] = delta.slice();
        if (l > 0) {
          const W = this.W[l]; const nd = new Array(aPrev.length).fill(0);
          for (let o = 0; o < W.length; o++) for (let i = 0; i < aPrev.length; i++) nd[i] += W[o][i] * delta[o];
          const z = zs[l - 1];
          delta = nd.map((v, i) => v * ACT[this.act].d(z[i], aPrev[i]));
        }
      }
      return { gW, gb, loss: this.lossOf(p, y), p };
    }
    // one optimisation step on a batch; returns mean loss
    // one optimisation step on a batch; returns mean loss (gradients accumulated in place, no per-sample allocation)
    trainBatch(X, Y, lr, l2 = 0) {
      const L = this.W.length; const n = X.length;
      const GW = this.W.map(W => W.map(r => new Float64Array(r.length))); const Gb = this.b.map(b => new Float64Array(b.length));
      let loss = 0;
      for (let s = 0; s < n; s++) {
        const { zs, as } = this.forward(X[s]); const y = Y[s]; const p = as[L];
        loss += this.lossOf(p, y);
        let delta = p.map((v, k) => (Number.isNaN(y[k]) ? 0 : v - y[k]));
        for (let l = L - 1; l >= 0; l--) {
          const aPrev = as[l], GWl = GW[l], Gbl = Gb[l];
          for (let o = 0; o < delta.length; o++) { const d = delta[o]; if (d === 0) continue; const row = GWl[o]; for (let i = 0; i < aPrev.length; i++) row[i] += d * aPrev[i]; Gbl[o] += d; }
          if (l > 0) {
            const W = this.W[l]; const nd = new Array(aPrev.length).fill(0);
            for (let o = 0; o < W.length; o++) { const d = delta[o]; if (d === 0) continue; const row = W[o]; for (let i = 0; i < aPrev.length; i++) nd[i] += row[i] * d; }
            const z = zs[l - 1]; const act = ACT[this.act];
            delta = nd.map((v, i) => v * act.d(z[i], aPrev[i]));
          }
        }
      }
      for (let l = 0; l < L; l++) { for (let o = 0; o < GW[l].length; o++) { for (let i = 0; i < GW[l][o].length; i++) GW[l][o][i] = GW[l][o][i] / n + l2 * this.W[l][o][i]; Gb[l][o] /= n; } }
      this.apply(GW, Gb, lr);
      return loss / n;
    }
    apply(GW, Gb, lr) {
      if (this.optim === 'sgd') {
        for (let l = 0; l < this.W.length; l++) for (let o = 0; o < this.W[l].length; o++) { for (let i = 0; i < this.W[l][o].length; i++) this.W[l][o][i] -= lr * GW[l][o][i]; this.b[l][o] -= lr * Gb[l][o]; }
        return;
      }
      const b1 = 0.9, b2 = 0.999, eps = 1e-8;
      if (!this.m) { this.m = { W: GW.map(W => W.map(r => r.map(() => 0))), b: Gb.map(b => b.map(() => 0)) }; this.v = { W: GW.map(W => W.map(r => r.map(() => 0))), b: Gb.map(b => b.map(() => 0)) }; }
      this.t++;
      const c1 = 1 - Math.pow(b1, this.t), c2 = 1 - Math.pow(b2, this.t);
      for (let l = 0; l < this.W.length; l++) for (let o = 0; o < this.W[l].length; o++) {
        for (let i = 0; i < this.W[l][o].length; i++) {
          const g = GW[l][o][i];
          this.m.W[l][o][i] = b1 * this.m.W[l][o][i] + (1 - b1) * g;
          this.v.W[l][o][i] = b2 * this.v.W[l][o][i] + (1 - b2) * g * g;
          this.W[l][o][i] -= lr * (this.m.W[l][o][i] / c1) / (Math.sqrt(this.v.W[l][o][i] / c2) + eps);
        }
        const g = Gb[l][o];
        this.m.b[l][o] = b1 * this.m.b[l][o] + (1 - b1) * g;
        this.v.b[l][o] = b2 * this.v.b[l][o] + (1 - b2) * g * g;
        this.b[l][o] -= lr * (this.m.b[l][o] / c1) / (Math.sqrt(this.v.b[l][o] / c2) + eps);
      }
    }
  }
  ML.MLP = MLP;

  // ---------- K-means ----------
  ML.dist2 = (a, b) => { let s = 0; for (let i = 0; i < a.length; i++) s += (a[i] - b[i]) ** 2; return s; };
  ML.kmeansInit = function (X, k, method, r) {
    const C = [];
    if (method === 'random' || X.length === 0) { for (let j = 0; j < k; j++) C.push(X[Math.floor(r() * X.length)].slice()); return C; }
    // k-means++
    C.push(X[Math.floor(r() * X.length)].slice());
    while (C.length < k) {
      const d = X.map(x => Math.min(...C.map(c => ML.dist2(x, c))));
      const s = d.reduce((a, b) => a + b, 0); let t = r() * s, idx = 0;
      for (; idx < d.length - 1; idx++) { t -= d[idx]; if (t <= 0) break; }
      C.push(X[idx].slice());
    }
    return C;
  };
  ML.kmeansAssign = (X, C) => X.map(x => { let best = 0, bd = Infinity; C.forEach((c, j) => { const d = ML.dist2(x, c); if (d < bd) { bd = d; best = j; } }); return best; });
  ML.kmeansUpdate = function (X, A, C) {
    return C.map((c, j) => { const pts = X.filter((_, i) => A[i] === j); if (!pts.length) return c.slice(); return c.map((_, d) => ML.mean(pts.map(p => p[d]))); });
  };
  ML.inertia = (X, A, C) => X.reduce((s, x, i) => s + ML.dist2(x, C[A[i]]), 0);
  ML.kmeans = function (X, k, method, seed, maxIt = 50) {
    const r = ML.rng(seed); let C = ML.kmeansInit(X, k, method, r); let A = ML.kmeansAssign(X, C);
    for (let it = 0; it < maxIt; it++) { const C2 = ML.kmeansUpdate(X, A, C); const A2 = ML.kmeansAssign(X, C2); const moved = C2.some((c, j) => ML.dist2(c, C[j]) > 1e-12); C = C2; A = A2; if (!moved) break; }
    return { C, A, inertia: ML.inertia(X, A, C) };
  };
  // how well clusters match hidden groups (0..1): each cluster votes for its majority group
  ML.purity = function (A, truth) {
    const by = {}; A.forEach((a, i) => { (by[a] = by[a] || {}); by[a][truth[i]] = (by[a][truth[i]] || 0) + 1; });
    let s = 0; Object.values(by).forEach(m => { s += Math.max(...Object.values(m)); }); return s / A.length;
  };

  // ---------- grid world (road exploration) ----------
  // cell types: 0 road, 1 wall, 2 trap, 3 goal
  ML.ACTIONS = [[0, -1], [1, 0], [0, 1], [-1, 0]]; // up, right, down, left
  ML.ARROWS = ['↑', '→', '↓', '←'];
  class Grid {
    constructor(w, h, cells, start, rewards) { this.w = w; this.h = h; this.cells = cells; this.start = start; this.rw = rewards; }
    idx(x, y) { return y * this.w + x; }
    xy(s) { return [s % this.w, Math.floor(s / this.w)]; }
    get nS() { return this.w * this.h; }
    reset() { return this.idx(this.start[0], this.start[1]); }
    step(s, a) {
      const [x, y] = this.xy(s); const [dx, dy] = ML.ACTIONS[a];
      let nx = x + dx, ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= this.w || ny >= this.h || this.cells[this.idx(nx, ny)] === 1) { nx = x; ny = y; }
      const ns = this.idx(nx, ny); const t = this.cells[ns];
      if (t === 3) return { s: ns, r: this.rw.goal, done: true, kind: 'goal' };
      if (t === 2) return { s: ns, r: this.rw.trap, done: true, kind: 'trap' };
      return { s: ns, r: this.rw.step, done: false, kind: 'step' };
    }
  }
  ML.Grid = Grid;
  ML.argmax = a => { let b = 0; for (let i = 1; i < a.length; i++) if (a[i] > a[b]) b = i; return b; };
  // follow the greedy policy from the start; returns {path, reached, ret}
  ML.greedyRollout = function (env, qOf, maxSteps = 60) {
    let s = env.reset(); const path = [s]; let ret = 0, kind = 'timeout';
    for (let t = 0; t < maxSteps; t++) { const a = ML.argmax(qOf(s)); const r = env.step(s, a); ret += r.r; s = r.s; path.push(s); if (r.done) { kind = r.kind; break; } }
    return { path, reached: kind === 'goal', kind, ret };
  };

  G.ML = ML;
})(window);
