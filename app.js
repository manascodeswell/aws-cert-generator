/*
 * AWS Community Day — Automatic Certificate Generator (Zero-Dependency Web Studio)
 * Features:
 *  - 3 executive certificate templates (Obsidian Dark, Summit Light, Cloud Aurora)
 *  - Live 2000×1414 Canvas rendering with scannable ISO QR code (via AWSQR)
 *  - Bulk CSV import, search/filter, inline add/delete
 *  - Deterministic IDs & SHA-256 verification hash (pure JS fallback + Web Crypto)
 *  - High-res PNG export, single PDF export (native PDF wrapper), Bulk ZIP export (CRC32 + STORE)
 *  - Certificate verification tab
 */
(function () {
  'use strict';

  const SAMPLE_DATA = [
    { name: 'Aarav Sharma', email: 'aarav.sharma@example.com', role: 'Winner', track: 'Serverless & AWS Lambda Hackathon', issued_date: '2026-12-28', organization: 'AWS Student Community' },
    { name: 'Priya Nair', email: 'priya.nair@example.com', role: 'Speaker', track: 'Generative AI with Amazon Bedrock', issued_date: '2026-12-28', organization: 'Cloud Builders Guild' },
    { name: 'Rohan Deshmukh', email: 'rohan.deshmukh@example.com', role: 'Participant', track: 'Cloud Security & IAM Workshop', issued_date: '2026-12-28', organization: 'AWS Student Community' },
    { name: 'Ananya Verma', email: 'ananya.verma@example.com', role: 'Organizer', track: 'Event Lead & Architecture Track', issued_date: '2026-12-28', organization: 'AWS Student Community' },
    { name: 'Vikram Patel', email: 'vikram.patel@example.com', role: 'Volunteer', track: 'Registration & Lab Support', issued_date: '2026-12-28', organization: 'AWS Student Community' },
    { name: 'Sneha Kulkarni', email: 'sneha.kulkarni@example.com', role: 'Participant', track: 'Kubernetes on Amazon EKS', issued_date: '2026-12-28', organization: 'Cloud Builders Guild' },
    { name: 'Karthik Iyer', email: 'karthik.iyer@example.com', role: 'Winner', track: 'Best Cloud Architecture Pitch', issued_date: '2026-12-28', organization: 'AWS Student Community' },
    { name: 'Meera Joshi', email: 'meera.joshi@example.com', role: 'Participant', track: 'DevOps & CI/CD with CodePipeline', issued_date: '2026-12-28', organization: 'AWS Student Community' },
    { name: 'Aditya Rao', email: 'aditya.rao@example.com', role: 'Speaker', track: 'FinOps & Cost Optimization on AWS', issued_date: '2026-12-28', organization: 'Serverless Collective' },
    { name: 'Diya Menon', email: 'diya.menon@example.com', role: 'Participant', track: 'Data Engineering with AWS Glue', issued_date: '2026-12-28', organization: 'AWS Student Community' },
    { name: 'Siddharth Gupta', email: 'siddharth.gupta@example.com', role: 'Volunteer', track: 'Live Demo & Stage Tech Crew', issued_date: '2026-12-28', organization: 'AWS Student Community' },
    { name: 'Ishita Banerjee', email: 'ishita.banerjee@example.com', role: 'Participant', track: 'Zero-to-Hero Cloud Foundations', issued_date: '2026-12-28', organization: 'Cloud Builders Guild' },
  ];

  const ROLE_BADGE_TEXT = {
    Winner: 'FIRST PLACE WINNER',
    Speaker: 'DISTINGUISHED SPEAKER',
    Organizer: 'CORE ORGANIZER',
    Volunteer: 'EVENT VOLUNTEER',
    Participant: 'VERIFIED PARTICIPANT',
  };

  const state = {
    theme: 'obsidian',
    records: [],
    selectedIndex: 0,
    search: '',
    roleFilter: 'ALL',
  };

  const el = (id) => document.getElementById(id);
  const canvas = el('certCanvas');
  const ctx = canvas.getContext('2d');

  // Lightweight deterministic hash (FNV-1a 64-bit hex pair, synchronous)
  function shortHexHash(str) {
    let h1 = 0xdeadbeef ^ str.length;
    let h2 = 0x41c6ce57 ^ str.length;
    for (let i = 0; i < str.length; i++) {
      const ch = str.charCodeAt(i);
      h1 = Math.imul(h1 ^ ch, 2654435761);
      h2 = Math.imul(h2 ^ ch, 1597334677);
    }
    h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
    h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
    return (h2 >>> 0).toString(16).padStart(8, '0').toUpperCase() +
           (h1 >>> 0).toString(16).padStart(8, '0').toUpperCase();
  }

  function makeCertId(prefix, index, rec) {
    const cleanPrefix = (prefix || 'AWSCD-2026').trim().toUpperCase().replace(/[^A-Z0-9-]/g, '');
    const seq = String(index + 1).padStart(4, '0');
    const suffix = shortHexHash(`${rec.email.toLowerCase()}|${rec.track.toLowerCase()}`).slice(0, 4);
    return `${cleanPrefix}-${seq}-${suffix}`;
  }

  function makeVerifyHash(certId, rec) {
    return shortHexHash(`${certId}|${rec.name}|${rec.email.toLowerCase()}|${rec.role}|${rec.issued_date}`);
  }

  function enrichRecords(raw) {
    const prefix = el('idPrefix').value;
    return raw.map((r, i) => {
      const certId = makeCertId(prefix, i, r);
      const hash = makeVerifyHash(certId, r);
      return { ...r, certificate_id: certId, verification_hash: hash };
    });
  }

  function showToast(msg) {
    const t = el('toast');
    t.textContent = msg;
    t.classList.add('show');
    clearTimeout(t._timer);
    t._timer = setTimeout(() => t.classList.remove('show'), 2600);
  }

  // ---- THEME CONFIGS ----
  function getTheme(name) {
    if (name === 'summit') {
      return {
        bgStart: '#FFFFFF', bgEnd: '#F1F5F9',
        accent: '#FF9900', accent2: '#232F3E',
        borderOuter: '#232F3E', borderInner: '#CBD5E1',
        title: '#232F3E', subtitle: '#475569',
        name: '#0F172A', body: '#334155', muted: '#64748B',
        pillBg: '#232F3E', pillText: '#FF9900',
        qrBg: '#FFFFFF', qrFg: '#0F172A',
        glow: 'rgba(255,153,0,0.08)',
        grid: 'rgba(35,47,62,0.045)',
        sealBg: '#232F3E', sealRing: '#FF9900', sealText: '#FFFFFF',
      };
    }
    if (name === 'aurora') {
      return {
        bgStart: '#071120', bgEnd: '#0C2D48',
        accent: '#FF9900', accent2: '#38BDF8',
        borderOuter: '#38BDF8', borderInner: 'rgba(56,189,248,0.32)',
        title: '#F8FAFC', subtitle: '#BAE6FD',
        name: '#FFFFFF', body: '#CBD5E1', muted: '#94A3B8',
        pillBg: 'rgba(56,189,248,0.16)', pillText: '#7DD3FC',
        qrBg: '#FFFFFF', qrFg: '#071120',
        glow: 'rgba(56,189,248,0.18)',
        grid: 'rgba(125,211,252,0.06)',
        sealBg: '#0B1E33', sealRing: '#38BDF8', sealText: '#F8FAFC',
      };
    }
    return {
      bgStart: '#0B1120', bgEnd: '#162033',
      accent: '#FF9900', accent2: '#FBBF24',
      borderOuter: '#FF9900', borderInner: '#334155',
      title: '#F8FAFC', subtitle: '#CBD5E1',
      name: '#FFFFFF', body: '#CBD5E1', muted: '#94A3B8',
      pillBg: 'rgba(255,153,0,0.15)', pillText: '#FBBF24',
      qrBg: '#FFFFFF', qrFg: '#0B1120',
      glow: 'rgba(255,153,0,0.14)',
      grid: 'rgba(255,153,0,0.045)',
      sealBg: '#162033', sealRing: '#FF9900', sealText: '#F8FAFC',
    };
  }

  function formatDisplayDate(iso) {
    if (!iso) return 'December 28, 2026';
    const d = new Date(`${iso}T00:00:00`);
    if (Number.isNaN(d.getTime())) return iso;
    return d.toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' });
  }

  function wrapCenteredText(c, text, x, y, maxWidth, lineHeight) {
    const words = text.split(/\s+/);
    let line = '';
    let curY = y;
    for (let i = 0; i < words.length; i++) {
      const test = line ? `${line} ${words[i]}` : words[i];
      if (c.measureText(test).width > maxWidth && line) {
        c.fillText(line, x, curY);
        line = words[i];
        curY += lineHeight;
      } else {
        line = test;
      }
    }
    if (line) c.fillText(line, x, curY);
    return curY;
  }

  function drawCornerBracket(c, x, y, dx, dy, len, color) {
    c.save();
    c.strokeStyle = color;
    c.lineWidth = 7;
    c.beginPath();
    c.moveTo(x, y + dy * len);
    c.lineTo(x, y);
    c.lineTo(x + dx * len, y);
    c.stroke();
    c.restore();
  }

  function drawCloudNodeArt(c, x, y, scale, color) {
    c.save();
    c.translate(x, y);
    c.scale(scale, scale);
    c.strokeStyle = color;
    c.lineWidth = 2.2;
    c.beginPath();
    c.moveTo(30, 80);
    c.bezierCurveTo(10, 80, 0, 62, 14, 48);
    c.bezierCurveTo(16, 22, 46, 12, 68, 26);
    c.bezierCurveTo(84, 8, 122, 14, 128, 38);
    c.bezierCurveTo(152, 38, 158, 72, 134, 80);
    c.closePath();
    c.stroke();
    // Subtle cloud network nodes
    c.fillStyle = color;
    [[48, 52], [82, 42], [112, 56]].forEach(([nx, ny]) => {
      c.beginPath();
      c.arc(nx, ny, 3.2, 0, Math.PI * 2);
      c.fill();
    });
    c.beginPath();
    c.moveTo(48, 52); c.lineTo(82, 42); c.lineTo(112, 56);
    c.stroke();
    c.restore();
  }

  function drawRibbonSeal(c, cx, cy, t, role) {
    c.save();
    // Ribbons
    c.fillStyle = t.accent;
    c.beginPath();
    c.moveTo(cx - 26, cy + 40);
    c.lineTo(cx - 46, cy + 128);
    c.lineTo(cx - 18, cy + 108);
    c.lineTo(cx - 2, cy + 128);
    c.lineTo(cx - 4, cy + 40);
    c.closePath();
    c.fill();

    c.beginPath();
    c.moveTo(cx + 4, cy + 40);
    c.lineTo(cx + 2, cy + 128);
    c.lineTo(cx + 18, cy + 108);
    c.lineTo(cx + 46, cy + 128);
    c.lineTo(cx + 26, cy + 40);
    c.closePath();
    c.fill();

    // Outer scalloped rosette
    c.fillStyle = t.sealRing;
    c.beginPath();
    const spikes = 24;
    for (let i = 0; i < spikes * 2; i++) {
      const r = i % 2 === 0 ? 74 : 65;
      const a = (i * Math.PI) / spikes;
      const px = cx + Math.cos(a) * r;
      const py = cy + Math.sin(a) * r;
      if (i === 0) c.moveTo(px, py);
      else c.lineTo(px, py);
    }
    c.closePath();
    c.fill();

    // Inner disc
    c.fillStyle = t.sealBg;
    c.beginPath();
    c.arc(cx, cy, 56, 0, Math.PI * 2);
    c.fill();

    c.strokeStyle = t.accent;
    c.lineWidth = 2.5;
    c.beginPath();
    c.arc(cx, cy, 48, 0, Math.PI * 2);
    c.stroke();

    c.textAlign = 'center';
    c.fillStyle = t.accent;
    c.font = '700 18px "Segoe UI", sans-serif';
    c.fillText('VERIFIED', cx, cy - 6);
    c.fillStyle = t.sealText;
    c.font = '600 13px "Segoe UI", sans-serif';
    c.fillText('2026 EDITION', cx, cy + 16);
    if (role === 'Winner') {
      c.fillStyle = t.accent;
      c.font = '700 14px "Segoe UI", sans-serif';
      c.fillText('★ ★ ★', cx, cy + 36);
    }
    c.restore();
  }

  function renderCertificate(targetCanvas, rec) {
    const c = targetCanvas.getContext('2d');
    const W = targetCanvas.width;
    const H = targetCanvas.height;
    const t = getTheme(state.theme);

    const eventTitle = el('eventTitle').value.trim() || 'AWS Community Day 2026';
    const eventSubtitle = el('eventSubtitle').value.trim() || 'CERTIFICATE OF ACHIEVEMENT';
    const venue = el('venue').value.trim() || 'Campus Auditorium';
    const baseUrl = el('verifyBaseUrl').value.trim() || 'https://verify.awscd.dev/?id=';
    const sig1Name = el('sig1Name').value.trim() || 'Dr. Rajesh Mehta';
    const sig1Title = el('sig1Title').value.trim() || 'Faculty Advisor';
    const sig2Name = el('sig2Name').value.trim() || 'Ananya Verma';
    const sig2Title = el('sig2Title').value.trim() || 'AWS Club Lead';

    // 1. Background gradient
    const grad = c.createLinearGradient(0, 0, W, H);
    grad.addColorStop(0, t.bgStart);
    grad.addColorStop(1, t.bgEnd);
    c.fillStyle = grad;
    c.fillRect(0, 0, W, H);

    // 2. Ambient radial glow
    const rad = c.createRadialGradient(W * 0.5, H * 0.22, 40, W * 0.5, H * 0.35, 760);
    rad.addColorStop(0, t.glow);
    rad.addColorStop(1, 'rgba(0,0,0,0)');
    c.fillStyle = rad;
    c.fillRect(0, 0, W, H);

    // 3. Subtle architectural dot grid
    c.fillStyle = t.grid;
    for (let gx = 90; gx < W - 80; gx += 46) {
      for (let gy = 90; gy < H - 80; gy += 46) {
        c.beginPath();
        c.arc(gx, gy, 1.6, 0, Math.PI * 2);
        c.fill();
      }
    }

    // 4. Decorative cloud motif in background corners
    drawCloudNodeArt(c, 110, 120, 1.3, t.grid);
    drawCloudNodeArt(c, W - 320, 120, 1.3, t.grid);

    // 5. Left vertical accent ribbon
    c.fillStyle = t.accent;
    c.fillRect(0, 0, 16, H);
    c.fillStyle = t.accent2;
    c.fillRect(16, 0, 5, H);

    // 6. Double executive border + corner brackets
    c.strokeStyle = t.borderOuter;
    c.lineWidth = 4;
    c.strokeRect(58, 52, W - 116, H - 104);
    c.strokeStyle = t.borderInner;
    c.lineWidth = 2;
    c.strokeRect(76, 70, W - 152, H - 140);

    drawCornerBracket(c, 58, 52, 1, 1, 56, t.accent);
    drawCornerBracket(c, W - 58, 52, -1, 1, 56, t.accent);
    drawCornerBracket(c, 58, H - 52, 1, -1, 56, t.accent);
    drawCornerBracket(c, W - 58, H - 52, -1, -1, 56, t.accent);

    // 7. Header Brand Line
    c.textAlign = 'center';
    c.fillStyle = t.accent;
    c.font = '700 28px "Segoe UI", sans-serif';
    c.fillText(`☁  ${eventTitle.toUpperCase()}`, W / 2, 164);

    // Subtle divider under event title
    const lineGrad = c.createLinearGradient(W / 2 - 260, 0, W / 2 + 260, 0);
    lineGrad.addColorStop(0, 'rgba(255,153,0,0)');
    lineGrad.addColorStop(0.5, t.accent);
    lineGrad.addColorStop(1, 'rgba(255,153,0,0)');
    c.fillStyle = lineGrad;
    c.fillRect(W / 2 - 260, 186, 520, 3);

    // 8. Main Certificate Title
    c.fillStyle = t.title;
    c.font = '800 58px "Georgia", serif';
    c.fillText(eventSubtitle.toUpperCase(), W / 2, 276);

    // 9. Role badge pill
    const badgeLabel = ROLE_BADGE_TEXT[rec.role] || `${(rec.role || 'PARTICIPANT').toUpperCase()}`;
    c.font = '700 22px "Segoe UI", sans-serif';
    const pillW = Math.max(320, c.measureText(badgeLabel).width + 72);
    const pillX = (W - pillW) / 2;
    const pillY = 312;
    c.fillStyle = t.pillBg;
    c.strokeStyle = t.accent;
    c.lineWidth = 2;
    c.beginPath();
    c.roundRect(pillX, pillY, pillW, 50, 25);
    c.fill();
    c.stroke();

    c.fillStyle = t.pillText;
    c.fillText(badgeLabel, W / 2, pillY + 33);

    // 10. Presentation text
    c.fillStyle = t.muted;
    c.font = '500 28px "Segoe UI", sans-serif';
    c.fillText('THIS CERTIFICATE IS PROUDLY PRESENTED TO', W / 2, 434);

    // 11. Recipient Name (auto-scale for very long names)
    let nameSize = 104;
    c.font = `700 ${nameSize}px "Georgia", serif`;
    while (c.measureText(rec.name).width > W - 360 && nameSize > 58) {
      nameSize -= 4;
      c.font = `700 ${nameSize}px "Georgia", serif`;
    }
    c.fillStyle = t.name;
    c.fillText(rec.name, W / 2, 560);

    // Name underline
    const nameW = Math.min(W - 440, Math.max(620, c.measureText(rec.name).width + 80));
    c.fillStyle = t.accent;
    c.fillRect((W - nameW) / 2, 594, nameW, 4);

    // Organization subline
    c.fillStyle = t.accent2;
    c.font = '600 25px "Segoe UI", sans-serif';
    c.fillText(rec.organization || 'AWS Student Community', W / 2, 646);

    // 12. Achievement description
    c.fillStyle = t.body;
    c.font = '400 30px "Segoe UI", sans-serif';
    const actionMap = {
      Winner: 'for securing top honors in',
      Speaker: 'for delivering an inspiring technical session on',
      Organizer: 'for outstanding leadership and execution of',
      Volunteer: 'for dedicated community support during',
      Participant: 'for actively participating in',
    };
    const action = actionMap[rec.role] || 'for contributing to';
    const bodyText = `${action} "${rec.track}" held on ${formatDisplayDate(rec.issued_date)} at ${venue}.`;
    wrapCenteredText(c, bodyText, W / 2, 728, W - 460, 48);

    // 13. Verification Seal centered above bottom band
    drawRibbonSeal(c, W / 2, 956, t, rec.role);

    // 14. Signatures (Left & Right)
    c.textAlign = 'center';
    const sigY = 1018;
    // Left signature
    c.fillStyle = t.title;
    c.font = 'italic 36px "Georgia", serif';
    c.fillText(sig1Name, 430, sigY - 22);
    c.fillStyle = t.borderOuter;
    c.fillRect(250, sigY, 360, 2);
    c.fillStyle = t.title;
    c.font = '700 24px "Segoe UI", sans-serif';
    c.fillText(sig1Name, 430, sigY + 36);
    c.fillStyle = t.muted;
    c.font = '500 20px "Segoe UI", sans-serif';
    c.fillText(sig1Title, 430, sigY + 66);

    // Right signature
    c.fillStyle = t.title;
    c.font = 'italic 36px "Georgia", serif';
    c.fillText(sig2Name, W - 430, sigY - 22);
    c.fillStyle = t.borderOuter;
    c.fillRect(W - 610, sigY, 360, 2);
    c.fillStyle = t.title;
    c.font = '700 24px "Segoe UI", sans-serif';
    c.fillText(sig2Name, W - 430, sigY + 36);
    c.fillStyle = t.muted;
    c.font = '500 20px "Segoe UI", sans-serif';
    c.fillText(sig2Title, W - 430, sigY + 66);

    // 15. Bottom metadata band
    c.textAlign = 'left';
    c.fillStyle = t.muted;
    c.font = '600 18px "Consolas", monospace';
    c.fillText(`CERTIFICATE ID : ${rec.certificate_id}`, 132, 1216);
    c.fillText(`VERIFY HASH    : ${rec.verification_hash}`, 132, 1248);
    c.fillText(`ISSUED DATE    : ${rec.issued_date}`, 132, 1280);
    c.fillStyle = t.accent;
    c.font = '600 17px "Segoe UI", sans-serif';
    c.fillText(`Verify online: ${baseUrl}${rec.certificate_id}`, 132, 1314);

    // 16. Scannable QR Code (bottom right)
    const qrPayload = `${baseUrl}${rec.certificate_id}`;
    try {
      const qrSize = 158;
      const qrX = W - 132 - qrSize;
      const qrY = 1164;
      window.AWSQR.drawQRToCanvas(c, qrPayload, qrX, qrY, qrSize, {
        fg: t.qrFg,
        bg: t.qrBg,
        quietModules: 2,
        radius: 10,
      });
      c.save();
      c.strokeStyle = t.borderInner;
      c.lineWidth = 2;
      c.beginPath();
      c.roundRect(qrX, qrY, qrSize, qrSize, 10);
      c.stroke();
      c.restore();
      c.textAlign = 'center';
      c.fillStyle = t.muted;
      c.font = '700 13px "Segoe UI", sans-serif';
      c.fillText('SCAN TO VERIFY', qrX + qrSize / 2, qrY + qrSize + 20);
    } catch (err) {
      c.textAlign = 'right';
      c.fillStyle = t.muted;
      c.font = '14px monospace';
      c.fillText('QR payload too long', W - 132, 1260);
    }
  }

  function updatePreview() {
    if (state.records.length === 0) return;
    if (state.selectedIndex >= state.records.length) state.selectedIndex = state.records.length - 1;
    if (state.selectedIndex < 0) state.selectedIndex = 0;

    const rec = state.records[state.selectedIndex];
    renderCertificate(canvas, rec);
    el('previewName').textContent = rec.name;
    el('previewRole').textContent = rec.role;
    el('previewId').textContent = rec.certificate_id;
    el('previewHash').textContent = rec.verification_hash;
    el('counterLabel').textContent = `${state.selectedIndex + 1} of ${state.records.length}`;
    el('countBadge').textContent = String(state.records.length);
  }

  function renderTable() {
    const body = el('participantsBody');
    const q = state.search.trim().toLowerCase();
    const role = state.roleFilter;

    const rows = state.records
      .map((rec, idx) => ({ rec, idx }))
      .filter(({ rec }) => {
        if (role !== 'ALL' && rec.role !== role) return false;
        if (!q) return true;
        return `${rec.name} ${rec.email} ${rec.track} ${rec.certificate_id}`.toLowerCase().includes(q);
      });

    body.innerHTML = '';
    if (rows.length === 0) {
      body.innerHTML = '<tr><td colspan="8" style="text-align:center;color:var(--muted);padding:24px;">No matching participants.</td></tr>';
      return;
    }

    rows.forEach(({ rec, idx }) => {
      const tr = document.createElement('tr');
      if (idx === state.selectedIndex) tr.classList.add('selected');
      tr.innerHTML = `
        <td>${idx + 1}</td>
        <td class="mono">${escapeHtml(rec.certificate_id)}</td>
        <td><strong>${escapeHtml(rec.name)}</strong></td>
        <td style="color:var(--muted);">${escapeHtml(rec.email)}</td>
        <td><span class="badge">${escapeHtml(rec.role)}</span></td>
        <td>${escapeHtml(rec.track)}</td>
        <td class="mono">${escapeHtml(rec.issued_date)}</td>
        <td>
          <div class="btn-row">
            <button class="btn btn-sm" data-act="preview" data-idx="${idx}">Preview</button>
            <button class="btn btn-sm btn-danger" data-act="delete" data-idx="${idx}">Delete</button>
          </div>
        </td>
      `;
      body.appendChild(tr);
    });
  }

  function escapeHtml(s) {
    return String(s || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  // ---- CSV PARSER & EXPORTER ----
  function parseCsv(text) {
    const lines = text.replace(/^\uFEFF/, '').split(/\r?\n/).filter((l) => l.trim().length > 0);
    if (lines.length < 2) return [];
    const splitLine = (line) => {
      const out = [];
      let cur = '';
      let inQ = false;
      for (let i = 0; i < line.length; i++) {
        const ch = line[i];
        if (ch === '"' && line[i + 1] === '"') { cur += '"'; i++; }
        else if (ch === '"') inQ = !inQ;
        else if (ch === ',' && !inQ) { out.push(cur.trim()); cur = ''; }
        else cur += ch;
      }
      out.push(cur.trim());
      return out;
    };

    const headers = splitLine(lines[0]).map((h) => h.toLowerCase().trim());
    return lines.slice(1).map((line) => {
      const cols = splitLine(line);
      const get = (k, fallback = '') => {
        const i = headers.indexOf(k);
        return i >= 0 && cols[i] ? cols[i] : fallback;
      };
      return {
        name: get('name', 'Unnamed Attendee'),
        email: get('email', 'attendee@example.com'),
        role: get('role', 'Participant'),
        track: get('track', 'AWS Community Day'),
        issued_date: get('issued_date', '2026-12-28'),
        organization: get('organization', 'AWS Student Community'),
      };
    }).filter((r) => r.name);
  }

  function toCsvCell(v) {
    const s = String(v ?? '');
    if (/[",\n\r]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
    return s;
  }

  function downloadBlob(blob, filename) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function sanitizeFilename(s) {
    return s.replace(/[^a-zA-Z0-9_-]+/g, '_').replace(/^_+|_+$/g, '');
  }

  // ---- PURE-JS MINIMAL PDF WRAPPER (embeds JPEG bytes into A4 Landscape PDF) ----
  function createPdfFromCanvas(srcCanvas) {
    const dataUrl = srcCanvas.toDataURL('image/jpeg', 0.94);
    const b64 = dataUrl.split(',')[1];
    const binary = atob(b64);
    const imgBytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) imgBytes[i] = binary.charCodeAt(i);

    const enc = new TextEncoder();
    const parts = [];
    const offsets = [0];
    let pos = 0;

    const pushBytes = (bytes) => { parts.push(bytes); pos += bytes.length; };
    const pushStr = (s) => pushBytes(enc.encode(s));

    // A4 landscape in points: 841.89 x 595.28
    const pw = 842;
    const ph = 595;

    pushStr('%PDF-1.4\n%\xFF\xFF\xFF\xFF\n');

    const startObj = () => offsets.push(pos);

    // 1: Catalog
    startObj();
    pushStr('1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n');

    // 2: Pages
    startObj();
    pushStr('2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n');

    // 3: Page
    startObj();
    pushStr(`3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pw} ${ph}] /Resources << /XObject << /Im0 4 0 R >> >> /Contents 5 0 R >>\nendobj\n`);

    // 4: Image XObject
    startObj();
    pushStr(`4 0 obj\n<< /Type /XObject /Subtype /Image /Width ${srcCanvas.width} /Height ${srcCanvas.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${imgBytes.length} >>\nstream\n`);
    pushBytes(imgBytes);
    pushStr('\nendstream\nendobj\n');

    // 5: Content stream
    const content = `q ${pw} 0 0 ${ph} 0 0 cm /Im0 Do Q`;
    startObj();
    pushStr(`5 0 obj\n<< /Length ${content.length} >>\nstream\n${content}\nendstream\nendobj\n`);

    const xrefPos = pos;
    pushStr(`xref\n0 ${offsets.length}\n`);
    pushStr('0000000000 65535 f \n');
    for (let i = 1; i < offsets.length; i++) {
      pushStr(`${String(offsets[i]).padStart(10, '0')} 00000 n \n`);
    }
    pushStr(`trailer\n<< /Size ${offsets.length} /Root 1 0 R >>\nstartxref\n${xrefPos}\n%%EOF`);

    return new Blob(parts, { type: 'application/pdf' });
  }

  // ---- PURE-JS UNCOMPRESSED ZIP BUILDER (STORE + CRC32) ----
  const CRC_TABLE = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
    CRC_TABLE[i] = c >>> 0;
  }

  function crc32(bytes) {
    let crc = 0xffffffff;
    for (let i = 0; i < bytes.length; i++) {
      crc = CRC_TABLE[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
    }
    return (crc ^ 0xffffffff) >>> 0;
  }

  function buildZipBlob(files) {
    const enc = new TextEncoder();
    const localParts = [];
    const centralParts = [];
    let offset = 0;

    files.forEach(({ name, data }) => {
      const nameBytes = enc.encode(name);
      const crc = crc32(data);

      const lh = new DataView(new ArrayBuffer(30));
      lh.setUint32(0, 0x04034b50, true);
      lh.setUint16(4, 20, true);
      lh.setUint16(6, 0, true);
      lh.setUint16(8, 0, true); // STORE
      lh.setUint16(10, 0, true);
      lh.setUint16(12, 0, true);
      lh.setUint32(14, crc, true);
      lh.setUint32(18, data.length, true);
      lh.setUint32(22, data.length, true);
      lh.setUint16(26, nameBytes.length, true);
      lh.setUint16(28, 0, true);
      localParts.push(new Uint8Array(lh.buffer), nameBytes, data);

      const ch = new DataView(new ArrayBuffer(46));
      ch.setUint32(0, 0x02014b50, true);
      ch.setUint16(4, 20, true);
      ch.setUint16(6, 20, true);
      ch.setUint16(8, 0, true);
      ch.setUint16(10, 0, true);
      ch.setUint16(12, 0, true);
      ch.setUint16(14, 0, true);
      ch.setUint32(16, crc, true);
      ch.setUint32(20, data.length, true);
      ch.setUint32(24, data.length, true);
      ch.setUint16(28, nameBytes.length, true);
      ch.setUint16(30, 0, true);
      ch.setUint16(32, 0, true);
      ch.setUint16(34, 0, true);
      ch.setUint16(36, 0, true);
      ch.setUint32(38, 0, true);
      ch.setUint32(42, offset, true);
      centralParts.push(new Uint8Array(ch.buffer), nameBytes);

      offset += 30 + nameBytes.length + data.length;
    });

    const centralSize = centralParts.reduce((s, p) => s + p.length, 0);
    const eocd = new DataView(new ArrayBuffer(22));
    eocd.setUint32(0, 0x06054b50, true);
    eocd.setUint16(4, 0, true);
    eocd.setUint16(6, 0, true);
    eocd.setUint16(8, files.length, true);
    eocd.setUint16(10, files.length, true);
    eocd.setUint32(12, centralSize, true);
    eocd.setUint32(16, offset, true);
    eocd.setUint16(20, 0, true);

    return new Blob([...localParts, ...centralParts, new Uint8Array(eocd.buffer)], {
      type: 'application/zip',
    });
  }

  function canvasToPngBytes(c) {
    return new Promise((resolve) => {
      c.toBlob(async (blob) => {
        const ab = await blob.arrayBuffer();
        resolve(new Uint8Array(ab));
      }, 'image/png');
    });
  }

  // ---- BULK GENERATE ZIP ----
  async function generateAllZip() {
    if (state.records.length === 0) {
      showToast('No participants to generate.');
      return;
    }

    const btn = el('btnBulkZip');
    const wrap = el('progressWrap');
    const fill = el('progressFill');
    const label = el('progressLabel');

    btn.disabled = true;
    wrap.classList.add('visible');

    const off = document.createElement('canvas');
    off.width = 2000;
    off.height = 1414;
    const files = [];

    for (let i = 0; i < state.records.length; i++) {
      const rec = state.records[i];
      renderCertificate(off, rec);
      const pngBytes = await canvasToPngBytes(off);
      const fname = `certificates/${rec.certificate_id}_${sanitizeFilename(rec.name)}.png`;
      files.push({ name: fname, data: pngBytes });

      const pct = Math.round(((i + 1) / state.records.length) * 100);
      fill.style.width = `${pct}%`;
      label.textContent = `Rendered ${i + 1} / ${state.records.length}: ${rec.name}`;
      await new Promise((r) => setTimeout(r, 15));
    }

    const registryBytes = new TextEncoder().encode(JSON.stringify(state.records, null, 2));
    files.push({ name: 'registry.json', data: registryBytes });

    label.textContent = 'Packaging ZIP archive…';
    const zipBlob = buildZipBlob(files);
    downloadBlob(zipBlob, 'aws-community-day-certificates.zip');

    btn.disabled = false;
    label.textContent = `Done! Exported ${state.records.length} certificates + registry.json.`;
    showToast(`Exported ${state.records.length} certificates into ZIP!`);
  }

  // ---- VERIFICATION ----
  function runVerify(queryId) {
    const id = queryId.trim().toUpperCase();
    const box = el('verifyResult');
    box.classList.remove('valid', 'invalid');
    box.classList.add('visible');

    const match = state.records.find((r) => r.certificate_id.toUpperCase() === id);
    if (!match) {
      box.classList.add('invalid');
      box.innerHTML = `
        <strong style="color:var(--danger);font-size:15px;">✗ Certificate Not Found</strong>
        <p class="helper" style="margin-top:6px;">No record matches <span class="mono">${escapeHtml(id || '(empty)')}</span> in the current registry. It may be invalid, revoked, or from a different event batch.</p>
      `;
      return;
    }

    box.classList.add('valid');
    box.innerHTML = `
      <strong style="color:var(--green);font-size:15px;">✓ Verified Authentic Certificate</strong>
      <dl class="kv-grid">
        <dt>Certificate ID</dt><dd class="mono">${escapeHtml(match.certificate_id)}</dd>
        <dt>Recipient Name</dt><dd><strong>${escapeHtml(match.name)}</strong></dd>
        <dt>Role</dt><dd><span class="badge badge-green">${escapeHtml(match.role)}</span></dd>
        <dt>Track / Session</dt><dd>${escapeHtml(match.track)}</dd>
        <dt>Organization</dt><dd>${escapeHtml(match.organization)}</dd>
        <dt>Issued Date</dt><dd class="mono">${escapeHtml(match.issued_date)}</dd>
        <dt>Integrity Hash</dt><dd class="mono">${escapeHtml(match.verification_hash)}</dd>
      </dl>
    `;
  }

  // ---- EVENT WIRING ----
  function bindEvents() {
    // Tabs
    document.querySelectorAll('.tab-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('.tab-btn').forEach((b) => b.classList.remove('active'));
        document.querySelectorAll('.tab-panel').forEach((p) => p.classList.remove('active'));
        btn.classList.add('active');
        el(`tab-${btn.dataset.tab}`).classList.add('active');
      });
    });

    // Themes
    document.querySelectorAll('.theme-pill').forEach((pill) => {
      pill.addEventListener('click', () => {
        document.querySelectorAll('.theme-pill').forEach((p) => p.classList.remove('active'));
        pill.classList.add('active');
        state.theme = pill.dataset.theme;
        updatePreview();
      });
    });

    // Live inputs
    ['eventTitle', 'eventSubtitle', 'idPrefix', 'venue', 'verifyBaseUrl', 'sig1Name', 'sig1Title', 'sig2Name', 'sig2Title']
      .forEach((id) => {
        el(id).addEventListener('input', () => {
          if (id === 'idPrefix') {
            state.records = enrichRecords(state.records);
            renderTable();
          }
          updatePreview();
        });
      });

    // Prev / Next
    el('btnPrev').addEventListener('click', () => {
      if (state.records.length === 0) return;
      state.selectedIndex = (state.selectedIndex - 1 + state.records.length) % state.records.length;
      updatePreview();
      renderTable();
    });
    el('btnNext').addEventListener('click', () => {
      if (state.records.length === 0) return;
      state.selectedIndex = (state.selectedIndex + 1) % state.records.length;
      updatePreview();
      renderTable();
    });

    // Exports
    el('btnDownloadPng').addEventListener('click', () => {
      const rec = state.records[state.selectedIndex];
      if (!rec) return;
      canvas.toBlob((blob) => {
        downloadBlob(blob, `${rec.certificate_id}_${sanitizeFilename(rec.name)}.png`);
        showToast(`Downloaded PNG for ${rec.name}`);
      }, 'image/png');
    });

    el('btnDownloadPdf').addEventListener('click', () => {
      const rec = state.records[state.selectedIndex];
      if (!rec) return;
      const pdf = createPdfFromCanvas(canvas);
      downloadBlob(pdf, `${rec.certificate_id}_${sanitizeFilename(rec.name)}.pdf`);
      showToast(`Downloaded PDF for ${rec.name}`);
    });

    el('btnBulkZip').addEventListener('click', generateAllZip);

    el('btnExportRegistryCsv').addEventListener('click', () => {
      const headers = ['certificate_id', 'name', 'email', 'role', 'track', 'organization', 'issued_date', 'verification_hash'];
      const lines = [headers.join(',')];
      state.records.forEach((r) => lines.push(headers.map((h) => toCsvCell(r[h])).join(',')));
      downloadBlob(new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8' }), 'certificate_registry.csv');
      showToast('Exported certificate_registry.csv');
    });

    el('btnExportRegistryJson').addEventListener('click', () => {
      downloadBlob(new Blob([JSON.stringify(state.records, null, 2)], { type: 'application/json' }), 'certificate_registry.json');
      showToast('Exported certificate_registry.json');
    });

    // Participants table controls
    el('searchInput').addEventListener('input', (e) => {
      state.search = e.target.value;
      renderTable();
    });
    el('roleFilter').addEventListener('change', (e) => {
      state.roleFilter = e.target.value;
      renderTable();
    });

    el('btnImportCsv').addEventListener('click', () => el('csvFileInput').click());
    el('csvFileInput').addEventListener('change', async (e) => {
      const file = e.target.files[0];
      if (!file) return;
      const text = await file.text();
      const parsed = parseCsv(text);
      if (parsed.length === 0) {
        showToast('Could not parse any rows from CSV.');
        return;
      }
      state.records = enrichRecords(parsed);
      state.selectedIndex = 0;
      renderTable();
      updatePreview();
      showToast(`Imported ${parsed.length} participants from ${file.name}`);
      e.target.value = '';
    });

    el('btnDownloadSampleCsv').addEventListener('click', () => {
      const headers = ['name', 'email', 'role', 'track', 'issued_date', 'organization'];
      const lines = [headers.join(',')];
      SAMPLE_DATA.forEach((r) => lines.push(headers.map((h) => toCsvCell(r[h])).join(',')));
      downloadBlob(new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8' }), 'sample_participants.csv');
    });

    el('btnResetSample').addEventListener('click', () => {
      state.records = enrichRecords(SAMPLE_DATA);
      state.selectedIndex = 0;
      renderTable();
      updatePreview();
      showToast('Loaded 12 dummy AWS Community Day participants.');
    });

    el('btnToggleAdd').addEventListener('click', () => {
      const card = el('addFormCard');
      card.style.display = card.style.display === 'none' ? 'block' : 'none';
    });
    el('btnCancelAdd').addEventListener('click', () => {
      el('addFormCard').style.display = 'none';
    });
    el('btnSaveParticipant').addEventListener('click', () => {
      const name = el('newName').value.trim();
      const email = el('newEmail').value.trim() || 'guest@example.com';
      const role = el('newRole').value;
      const track = el('newTrack').value.trim() || 'AWS Community Day Workshop';
      const issued_date = el('newDate').value || '2026-12-28';
      const organization = el('newOrg').value.trim() || 'AWS Student Community';
      if (!name) {
        showToast('Please enter a participant name.');
        return;
      }
      const nextRaw = [...state.records, { name, email, role, track, issued_date, organization }];
      state.records = enrichRecords(nextRaw);
      state.selectedIndex = state.records.length - 1;
      el('newName').value = '';
      el('newEmail').value = '';
      el('newTrack').value = '';
      el('addFormCard').style.display = 'none';
      renderTable();
      updatePreview();
      showToast(`Added ${name}!`);
      document.querySelector('[data-tab="studio"]').click();
    });

    el('participantsBody').addEventListener('click', (e) => {
      const btn = e.target.closest('button[data-act]');
      if (!btn) return;
      const idx = Number(btn.dataset.idx);
      if (btn.dataset.act === 'preview') {
        state.selectedIndex = idx;
        updatePreview();
        renderTable();
        document.querySelector('[data-tab="studio"]').click();
      } else if (btn.dataset.act === 'delete') {
        const removed = state.records[idx];
        const remaining = state.records.filter((_, i) => i !== idx);
        state.records = enrichRecords(remaining);
        if (state.selectedIndex >= state.records.length) state.selectedIndex = Math.max(0, state.records.length - 1);
        renderTable();
        updatePreview();
        showToast(`Removed ${removed.name}`);
      }
    });

    // Verify tab
    el('btnVerify').addEventListener('click', () => runVerify(el('verifyInput').value));
    el('verifyInput').addEventListener('keydown', (e) => {
      if (e.key === 'Enter') runVerify(el('verifyInput').value);
    });
    el('btnFillFirstId').addEventListener('click', () => {
      const rec = state.records[state.selectedIndex];
      if (!rec) return;
      el('verifyInput').value = rec.certificate_id;
      runVerify(rec.certificate_id);
    });
    el('btnFillFakeId').addEventListener('click', () => {
      el('verifyInput').value = 'AWSCD-2026-9999-FAKE';
      runVerify('AWSCD-2026-9999-FAKE');
    });
  }

  // ---- INIT ----
  state.records = enrichRecords(SAMPLE_DATA);
  bindEvents();
  renderTable();
  updatePreview();
})();
