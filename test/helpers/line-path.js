// test/helpers/line-path.js — a forecast line's SVG path as the settings page's pictures draw it
// (src/pkjs/forecast-graphs/domain/chart-curve.js path): 'M' its first point, then for each
// vertex after it either ' L' to the vertex (straight: Pebble Time, the Classic, or a line's last
// vertex), or ' L' to its corner's start and ' Q' through the corner, its control point the
// vertex. A run that starts or ends on a vertex's corner (a days graph's two parts, a run after a
// gap) starts or ends on the corner at the vertex's column. One reader for every test, so a test
// reads a line's vertices or its rows the way the page draws them. The page writes each point to a
// hundredth of a unit (chart-curve.js at), so a test compares what it reads back at that precision
// (near).
'use strict';

const PRECISION = 0.01;   // a path's points, in the picture's units

/**
 * Whether a number read back from a path is the one drawn, at the path's precision: a point
 * lies within half a hundredth of the one drawn, and a number worked out from two of them (a
 * length, a y between them) within a hundredth for each.
 * @param {number} got Read back from the path.
 * @param {number} want The number drawn.
 * @param {number} [points] How many of the path's points it is worked out from (1).
 * @returns {boolean}
 */
function near(got, want, points) {
  return Math.abs(got - want) <= PRECISION * (points || 1);
}

/**
 * The path's commands in order, each with its points.
 * @param {string} d SVG path data.
 * @returns {Array.<{op: string, pts: Array.<Array.<number>>}>}
 */
function commands(d) {
  return d.trim().split(/ (?=[MLQZ])/).map((cmd) => ({
    op: cmd[0],
    pts: [...cmd.slice(1).matchAll(/(-?[\d.]+(?:e-?\d+)?),(-?[\d.]+(?:e-?\d+)?)/g)]
      .map((p) => [Number(p[1]), Number(p[2])]),
  }));
}

/**
 * The vertices a line's path passes or turns at, left to right: its first point, each corner's
 * control point (its vertex), and each straight piece's end that no corner follows. For a whole
 * line (from its first vertex to its last) these are exactly its vertices; a run that starts or
 * ends on a corner gives that vertex's column with the corner's y there.
 * @param {string} d SVG path data.
 * @returns {Array.<Array.<number>>} [x, y] per vertex.
 */
function lineVertices(d) {
  const cmds = commands(d);
  const out = [];
  cmds.forEach((c, i) => {
    const prev = cmds[i - 1], next = cmds[i + 1];
    if (c.op === 'M') {
      out.push(c.pts[0]);   // the first vertex, or the column of a run's first corner
    } else if (c.op === 'L' && !(next && next.op === 'Q')) {
      out.push(c.pts[0]);   // a vertex without a corner
    } else if (c.op === 'Q' && !(prev && prev.op === 'M')) {
      // The corner's vertex, or a run's last corner up to the vertex's column. A run's first
      // corner from its column on gave its column as the M point.
      out.push(next ? c.pts[0] : c.pts[1]);
    }
  });
  return out;
}

/**
 * The path's y at each column, as a function of the column: on a straight piece its line, on a
 * corner the quadratic's point over x (its x rises with t, so one t); null where the path doesn't
 * reach x. It reads the path once, for a caller that asks at many columns.
 * @param {string} d SVG path data.
 * @returns {function(number): ?number}
 */
function pathYs(d) {
  const cmds = commands(d);
  return (x) => {
    let at = null;
    for (const c of cmds) {
      if (c.op === 'Z') { break; }
      if (c.op === 'M') { at = c.pts[0]; continue; }
      const end = c.pts[c.pts.length - 1];
      if (x >= at[0] && x <= end[0]) {
        if (c.op === 'L') {
          return end[0] === at[0] ? end[1] : at[1] + (end[1] - at[1]) * (x - at[0]) / (end[0] - at[0]);
        }
        const ctl = c.pts[0];
        // x(t) = (1 - t)^2 x0 + 2 (1 - t) t cx + t^2 x1, solved for t by bisection.
        const bx = (t) => (1 - t) * (1 - t) * at[0] + 2 * (1 - t) * t * ctl[0] + t * t * end[0];
        let lo = 0, hi = 1;
        for (let k = 0; k < 60; k++) {
          const mid = (lo + hi) / 2;
          if (bx(mid) < x) { lo = mid; } else { hi = mid; }
        }
        const t = (lo + hi) / 2;
        return (1 - t) * (1 - t) * at[1] + 2 * (1 - t) * t * ctl[1] + t * t * end[1];
      }
      at = end;
    }
    return null;
  };
}

/**
 * The path's y at column x (pathYs).
 * @param {string} d SVG path data.
 * @param {number} x The column.
 * @returns {?number}
 */
function pathY(d, x) {
  return pathYs(d)(x);
}

module.exports = { PRECISION, commands, lineVertices, near, pathY, pathYs };
