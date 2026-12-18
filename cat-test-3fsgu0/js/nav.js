// Purrvale: lightweight walkable navigation grid + 8-direction A* for Animal Control catchers.
// Pure logic (no THREE dependency): the game passes in its own "is this spot blocked for a catcher" checks.

export function createCatcherNav(opts) {
  const CELL = opts.cell || 1.0;
  const B = opts.bounds; // { x0, x1, z0, z1 }
  const blocked = opts.blocked;   // (x, z, r, allowAC) -> bool
  const canStep = opts.canStep;   // (x0, z0, x1, z1, r, allowAC) -> bool
  const nx = Math.ceil((B.x1 - B.x0) / CELL), nz = Math.ceil((B.z1 - B.z0) / CELL);
  const N = nx * nz;
  const grids = { out: null, ac: null };
  const builtKey = { out: null, ac: null };
  const R_OUT = 0.4, R_AC = 0.27;
  const stats = { builds: 0, queries: 0, buildMs: 0, lastQueryMs: 0, maxExpansions: 0, failures: 0 };

  const cx = i => B.x0 + (i + 0.5) * CELL;
  const cz = k => B.z0 + (k + 0.5) * CELL;
  const ci = x => Math.max(0, Math.min(nx - 1, Math.floor((x - B.x0) / CELL)));
  const ck = z => Math.max(0, Math.min(nz - 1, Math.floor((z - B.z0) / CELL)));

  function grid(allowAC) {
    const key = allowAC ? 'ac' : 'out';
    const stamp = opts.stamp ? opts.stamp() : 0;
    if (grids[key] && builtKey[key] === stamp) return grids[key];
    const t0 = (typeof performance !== 'undefined' ? performance.now() : Date.now());
    const g = new Uint8Array(N);
    const r = allowAC ? R_AC : R_OUT;
    for (let k = 0; k < nz; k++) for (let i = 0; i < nx; i++) {
      g[k * nx + i] = blocked(cx(i), cz(k), r, !!allowAC) ? 0 : 1;
    }
    // erode cells whose centre is fine but that sit in a pinch between obstacles? clearance radius already handles it.
    grids[key] = g; builtKey[key] = stamp; stats.builds++;
    stats.buildMs = (typeof performance !== 'undefined' ? performance.now() : Date.now()) - t0;
    return g;
  }

  function nearestWalkable(g, x, z, maxRing = 7) {
    const i0 = ci(x), k0 = ck(z);
    if (g[k0 * nx + i0]) return k0 * nx + i0;
    let best = -1, bd = Infinity;
    for (let ring = 1; ring <= maxRing; ring++) {
      for (let dk = -ring; dk <= ring; dk++) for (let di = -ring; di <= ring; di++) {
        if (Math.max(Math.abs(di), Math.abs(dk)) !== ring) continue;
        const i = i0 + di, k = k0 + dk;
        if (i < 0 || k < 0 || i >= nx || k >= nz) continue;
        const id = k * nx + i; if (!g[id]) continue;
        const d = Math.hypot(cx(i) - x, cz(k) - z);
        if (d < bd) { bd = d; best = id; }
      }
      if (best >= 0) return best;
    }
    return -1;
  }

  // line of sight for a catcher body: sample the segment finely with the live step check
  function los(x0, z0, x1, z1, allowAC, r) {
    const d = Math.hypot(x1 - x0, z1 - z0);
    const n = Math.max(1, Math.ceil(d / 0.3));
    let px = x0, pz = z0;
    for (let s = 1; s <= n; s++) {
      const qx = x0 + (x1 - x0) * s / n, qz = z0 + (z1 - z0) * s / n;
      if (!canStep(px, pz, qx, qz, r, !!allowAC)) return false;
      px = qx; pz = qz;
    }
    return true;
  }

  // binary heap
  function heapPush(h, id, f) {
    h.push([f, id]); let i = h.length - 1;
    while (i > 0) { const p = (i - 1) >> 1; if (h[p][0] <= h[i][0]) break; [h[p], h[i]] = [h[i], h[p]]; i = p; }
  }
  function heapPop(h) {
    const top = h[0], last = h.pop();
    if (h.length) { h[0] = last; let i = 0; for (;;) { const l = 2 * i + 1, r = 2 * i + 2; let m = i; if (l < h.length && h[l][0] < h[m][0]) m = l; if (r < h.length && h[r][0] < h[m][0]) m = r; if (m === i) break; [h[m], h[i]] = [h[i], h[m]]; i = m; } }
    return top;
  }

  const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];
  let gScore = new Float32Array(N), came = new Int32Array(N), seen = new Int32Array(N), closed = new Int32Array(N), stampId = 0;

  // Returns { pts: [[x,z],...], reached: bool } or null. pts excludes the start, ends at goal (or snapped goal).
  function findPath(sx, sz, gx, gz, allowAC = false, maxExpand = 5000) {
    const t0 = (typeof performance !== 'undefined' ? performance.now() : Date.now());
    stats.queries++;
    const g = grid(allowAC);
    const r = allowAC ? 0.26 : 0.34;
    const s = nearestWalkable(g, sx, sz), t = nearestWalkable(g, gx, gz);
    if (s < 0 || t < 0) { stats.failures++; return null; }
    const ti = t % nx, tk = (t / nx) | 0;
    const hcost = id => { const dx = Math.abs(id % nx - ti), dz = Math.abs(((id / nx) | 0) - tk); return Math.max(dx, dz) + 0.41421 * Math.min(dx, dz); };
    stampId++;
    const open = [];
    gScore[s] = 0; came[s] = -1; seen[s] = stampId;
    heapPush(open, s, hcost(s));
    let found = false, best = s, bestH = hcost(s), expansions = 0;
    while (open.length) {
      const [, cur] = heapPop(open);
      if (closed[cur] === stampId) continue;
      closed[cur] = stampId;
      if (cur === t) { found = true; break; }
      if (++expansions > maxExpand) break;
      const hc = hcost(cur); if (hc < bestH) { bestH = hc; best = cur; }
      const i = cur % nx, k = (cur / nx) | 0;
      for (const [di, dk] of DIRS) {
        const ni = i + di, nk = k + dk;
        if (ni < 0 || nk < 0 || ni >= nx || nk >= nz) continue;
        const nid = nk * nx + ni;
        if (!g[nid] || closed[nid] === stampId) continue;
        const diag = di !== 0 && dk !== 0;
        if (diag && (!g[k * nx + ni] || !g[nk * nx + i])) continue; // never cut building corners
        const ng = gScore[cur] + (diag ? 1.41421 : 1);
        if (seen[nid] !== stampId || ng < gScore[nid]) {
          seen[nid] = stampId; gScore[nid] = ng; came[nid] = cur;
          heapPush(open, nid, ng + hcost(nid) * 1.001);
        }
      }
    }
    stats.maxExpansions = Math.max(stats.maxExpansions, expansions);
    const end = found ? t : best;
    if (!found) stats.failures++;
    const cells = [];
    for (let c = end; c !== -1 && c !== s; c = came[c]) cells.push(c);
    cells.reverse();
    let pts = cells.map(c => [cx(c % nx), cz((c / nx) | 0)]);
    // final point: the real goal if reachable in a straight line from the last cell, else the snapped cell centre
    const last = pts.length ? pts[pts.length - 1] : [sx, sz];
    if (found && los(last[0], last[1], gx, gz, allowAC, r)) {
      if (pts.length) pts[pts.length - 1] = [gx, gz]; else pts.push([gx, gz]);
    }
    // string pulling (line-of-sight smoothing)
    const out = [];
    let ax = sx, az = sz, idx = 0;
    while (idx < pts.length) {
      let far = idx;
      for (let j = pts.length - 1; j > idx; j--) {
        if (los(ax, az, pts[j][0], pts[j][1], allowAC, r)) { far = j; break; }
      }
      // if even the next point isn't visible from the live position (start snapped), still take it
      out.push(pts[far]);
      ax = pts[far][0]; az = pts[far][1];
      idx = far + 1;
    }
    stats.lastQueryMs = (typeof performance !== 'undefined' ? performance.now() : Date.now()) - t0;
    return { pts: out, reached: found };
  }

  function cellWalkable(x, z, allowAC) { const g = grid(allowAC); return !!g[ck(z) * nx + ci(x)]; }

  return { findPath, los, cellWalkable, stats, grid, CELL, nx, nz };
}
