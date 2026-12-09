/**
 * Calibration print used to validate the folding mechanism: a fine grid,
 * panel identities and "up" arrows on both faces. A continuous diagonal
 * line crosses every crease, so any seam or discontinuity is obvious.
 */
export function drawTestFace(face, size = 2048) {
  const w = size, h = Math.round((size * 2) / 3);
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const g = c.getContext('2d');
  const P = w / 3;
  g.fillStyle = face === 'front' ? '#2a2a2c' : '#232325';
  g.fillRect(0, 0, w, h);

  g.strokeStyle = 'rgba(255,255,255,0.12)';
  g.lineWidth = 1;
  for (let x = 0; x <= w; x += P / 10) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke(); }
  for (let y = 0; y <= h; y += P / 10) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); }

  g.strokeStyle = 'rgba(255,255,255,0.5)';
  g.lineWidth = 2;
  for (let i = 1; i < 3; i++) { g.beginPath(); g.moveTo(i * P, 0); g.lineTo(i * P, h); g.stroke(); }
  g.beginPath(); g.moveTo(0, P); g.lineTo(w, P); g.stroke();

  // Continuity check: diagonals and a circle crossing creases
  g.strokeStyle = 'rgba(255,255,255,0.85)';
  g.lineWidth = 4;
  g.beginPath(); g.moveTo(0, 0); g.lineTo(w, h); g.stroke();
  g.beginPath(); g.moveTo(0, h); g.lineTo(w, 0); g.stroke();
  g.beginPath(); g.arc(w / 2, h / 2, P * 0.75, 0, Math.PI * 2); g.stroke();

  g.fillStyle = '#fff';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  for (let r = 0; r < 2; r++) {
    for (let col = 0; col < 3; col++) {
      const cx = col * P + P / 2, cy = r * P + P / 2;
      const id = `${face === 'front' ? 'F' : 'B'}${r * 3 + col + 1}`;
      g.font = `600 ${P * 0.22}px Inter, sans-serif`;
      g.fillText(id, cx, cy - P * 0.05);
      g.font = `500 ${P * 0.07}px Inter, sans-serif`;
      g.fillText(face === 'front' ? 'FRONT ↑' : 'BACK ↑', cx, cy + P * 0.16);
      // up arrow
      g.beginPath();
      g.moveTo(cx, cy - P * 0.42); g.lineTo(cx - P * 0.04, cy - P * 0.34); g.lineTo(cx + P * 0.04, cy - P * 0.34);
      g.closePath(); g.fill();
    }
  }
  return c;
}
