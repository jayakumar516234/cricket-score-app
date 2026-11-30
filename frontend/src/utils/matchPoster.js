/**
 * Generates an HD (1080x1350) Match Winner & Player of the Match Poster
 * optimized for Instagram Stories, WhatsApp Status & Facebook.
 * Works 100% offline via HTML5 Canvas.
 */

export function downloadMatchPoster(view) {
  if (!view || !view.match) return;
  const { match, innings = [] } = view;
  const home = match.homeTeam || { name: 'Team 1' };
  const away = match.awayTeam || { name: 'Team 2' };
  const r = match.result || {};
  const pom = match.playerOfMatch;

  const winnerTeam = r.winner === home.id ? home : r.winner === away.id ? away : null;
  const winnerName = winnerTeam ? winnerTeam.name : (r.tie ? 'MATCH TIED / DRAWN' : 'MATCH COMPLETED');

  const width = 1080;
  const height = 1380;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');

  // 1. Deep Stadium Background Gradient
  const bgGrad = ctx.createLinearGradient(0, 0, 0, height);
  bgGrad.addColorStop(0, '#040914');
  bgGrad.addColorStop(0.3, '#08152b');
  bgGrad.addColorStop(0.7, '#0b1d3a');
  bgGrad.addColorStop(1, '#030812');
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, width, height);

  // Stadium Spotlights & Glows
  drawRadialGlow(ctx, width * 0.15, 80, 320, 'rgba(16, 185, 129, 0.28)');
  drawRadialGlow(ctx, width * 0.85, 80, 320, 'rgba(59, 130, 246, 0.28)');
  drawRadialGlow(ctx, width * 0.5, 520, 420, 'rgba(245, 158, 11, 0.22)');
  drawRadialGlow(ctx, width * 0.5, 1050, 380, 'rgba(16, 185, 129, 0.16)');

  // Decorative Stadium Light Beams
  drawLightBeam(ctx, 120, 0, 280, 600, 'rgba(52, 211, 153, 0.08)');
  drawLightBeam(ctx, width - 120, 0, width - 280, 600, 'rgba(96, 165, 250, 0.08)');

  // Outer Golden & Emerald Frame
  ctx.strokeStyle = '#f59e0b';
  ctx.lineWidth = 4;
  roundRect(ctx, 32, 32, width - 64, height - 64, 28);
  ctx.stroke();

  ctx.strokeStyle = 'rgba(255, 255, 255, 0.15)';
  ctx.lineWidth = 1.5;
  roundRect(ctx, 44, 44, width - 88, height - 88, 20);
  ctx.stroke();

  let y = 85;

  // Header Tag
  ctx.fillStyle = 'rgba(16, 185, 129, 0.22)';
  roundRect(ctx, (width - 360) / 2, y, 360, 40, 20);
  ctx.fill();
  ctx.strokeStyle = '#10b981';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  ctx.fillStyle = '#34d399';
  ctx.font = 'bold 14px system-ui, -apple-system, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('⚡ CRICKET SCORE APP · OFFICIAL MATCH RESULT', width / 2, y + 25);

  y += 72;

  // Match Title
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 38px system-ui, -apple-system, sans-serif';
  ctx.fillText(`${home.name} vs ${away.name}`, width / 2, y);

  y += 34;

  // Format, Venue, Date
  ctx.fillStyle = '#94a3b8';
  ctx.font = '16px system-ui, -apple-system, sans-serif';
  const meta = [
    match.format ? `${match.format} (${match.overs} Overs)` : `${match.overs} Overs Match`,
    match.venue ? `📍 ${match.venue}` : '',
    match.date ? `📅 ${new Date(match.date).toLocaleDateString()}` : '',
  ].filter(Boolean).join('   |   ');
  ctx.fillText(meta, width / 2, y);

  y += 48;

  // Winner Trophy Section
  drawTrophyIcon(ctx, width / 2, y + 48);
  y += 130;

  ctx.fillStyle = '#fbbf24'; // Bright Gold
  ctx.font = 'bold 20px system-ui, -apple-system, sans-serif';
  ctx.fillText(r.tie ? '🤝 LEVEL SCORES' : '🏆 WINNERS & CHAMPIONS', width / 2, y);

  y += 58;

  // Winner Name with Dynamic Scaling
  let winnerFontSize = 54;
  ctx.font = `bold ${winnerFontSize}px system-ui, -apple-system, sans-serif`;
  while (ctx.measureText(winnerName).width > width - 180 && winnerFontSize > 30) {
    winnerFontSize -= 2;
    ctx.font = `bold ${winnerFontSize}px system-ui, -apple-system, sans-serif`;
  }
  ctx.fillStyle = '#ffffff';
  ctx.fillText(winnerName, width / 2, y);

  y += 42;

  // Result Summary Pill
  if (r.summary) {
    ctx.fillStyle = 'rgba(245, 158, 11, 0.2)';
    roundRect(ctx, (width - 580) / 2, y - 26, 580, 46, 23);
    ctx.fill();
    ctx.strokeStyle = '#f59e0b';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.fillStyle = '#fde68a';
    ctx.font = 'bold 20px system-ui, -apple-system, sans-serif';
    ctx.fillText(r.summary, width / 2, y + 5);
  }

  y += 75;

  // Teams Scores Grid
  const cardW = 450;
  const cardH = 175;
  const leftX = (width - (cardW * 2 + 28)) / 2;
  const rightX = leftX + cardW + 28;

  const innHome = innings.find((i) => i.battingTeam === home.id);
  const innAway = innings.find((i) => i.battingTeam === away.id);
  const sHome = innHome?.state;
  const sAway = innAway?.state;

  // Home Card
  drawTeamScoreCard(ctx, leftX, y, cardW, cardH, home.name, sHome, r.winner === home.id, innHome);
  // Away Card
  drawTeamScoreCard(ctx, rightX, y, cardW, cardH, away.name, sAway, r.winner === away.id, innAway);

  y += cardH + 50;

  // ⭐ Player of the Match Card ⭐
  if (pom) {
    const pomW = width - 150;
    const pomH = 220;
    const pomX = 75;

    // Glowing border container
    ctx.fillStyle = 'rgba(15, 23, 42, 0.9)';
    roundRect(ctx, pomX, y, pomW, pomH, 22);
    ctx.fill();
    ctx.strokeStyle = '#f59e0b';
    ctx.lineWidth = 2.5;
    ctx.stroke();

    // Crown Banner Header
    ctx.fillStyle = '#f59e0b';
    roundRect(ctx, pomX + (pomW - 320) / 2, y - 18, 320, 38, 19);
    ctx.fill();

    ctx.fillStyle = '#0f172a';
    ctx.font = 'bold 15px system-ui, -apple-system, sans-serif';
    ctx.fillText('👑 PLAYER OF THE MATCH', width / 2, y + 6);

    // Player Name
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 40px system-ui, -apple-system, sans-serif';
    ctx.fillText(pom.name || 'Star Player', width / 2, y + 70);

    // Summary Performance
    if (pom.summary) {
      ctx.fillStyle = '#34d399';
      ctx.font = 'bold 24px system-ui, -apple-system, sans-serif';
      ctx.fillText(`⚡ ${pom.summary}`, width / 2, y + 115);
    }

    // Points & Stats badges
    const pomTeam = pom.team === home.id ? home.name : pom.team === away.id ? away.name : '';
    ctx.fillStyle = '#94a3b8';
    ctx.font = '17px system-ui, -apple-system, sans-serif';
    ctx.fillText(`${pomTeam ? `${pomTeam}  ·  ` : ''}${pom.points ? `${pom.points} Match Points` : 'Outstanding Performance'}`, width / 2, y + 160);

    y += pomH + 45;
  } else {
    // Balanced Highlight Banner if no POM selected
    const hW = width - 150;
    const hH = 150;
    const hX = 75;

    ctx.fillStyle = 'rgba(15, 23, 42, 0.75)';
    roundRect(ctx, hX, y, hW, hH, 20);
    ctx.fill();
    ctx.strokeStyle = 'rgba(245, 158, 11, 0.4)';
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.fillStyle = '#fbbf24';
    ctx.font = 'bold 18px system-ui, -apple-system, sans-serif';
    ctx.fillText('🏏 MATCH CELEBRATION & HIGHLIGHTS', width / 2, y + 42);

    ctx.fillStyle = '#e2e8f0';
    ctx.font = '16px system-ui, -apple-system, sans-serif';
    ctx.fillText(`${home.name} and ${away.name} played an exciting cricket fixture!`, width / 2, y + 78);

    ctx.fillStyle = '#94a3b8';
    ctx.font = '14px system-ui, -apple-system, sans-serif';
    ctx.fillText('All scores verified & archived via Cricket Score App', width / 2, y + 110);

    y += hH + 40;
  }

  // Footer Watermark & Branding
  ctx.fillStyle = '#64748b';
  ctx.font = '14px system-ui, -apple-system, sans-serif';
  ctx.fillText('OFFICIAL DIGITAL SCORECARD · CRICKET SCORE APP · SHARE ON WHATSAPP & INSTAGRAM', width / 2, height - 70);

  // Download Trigger
  canvas.toBlob((blob) => {
    if (!blob) return;
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    const safeWinner = winnerName.replace(/[^a-zA-Z0-9_-]/g, '_');
    a.download = `${safeWinner}_Match_Winner_Poster.png`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  }, 'image/png');
}

function drawTeamScoreCard(ctx, x, y, w, h, name, state, isWinner, inn) {
  // Background card with shadow
  ctx.fillStyle = isWinner ? 'rgba(16, 185, 129, 0.16)' : 'rgba(255, 255, 255, 0.05)';
  roundRect(ctx, x, y, w, h, 18);
  ctx.fill();

  ctx.strokeStyle = isWinner ? '#10b981' : 'rgba(255, 255, 255, 0.15)';
  ctx.lineWidth = isWinner ? 2.5 : 1.2;
  ctx.stroke();

  // Winner indicator badge
  if (isWinner) {
    ctx.fillStyle = '#10b981';
    roundRect(ctx, x + 20, y + 16, 75, 22, 11);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 11px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('WINNER', x + 57, y + 31);
  }

  // Team Name
  ctx.textAlign = 'left';
  ctx.fillStyle = isWinner ? '#34d399' : '#e2e8f0';
  ctx.font = 'bold 22px system-ui, -apple-system, sans-serif';
  const nameY = isWinner ? y + 64 : y + 44;
  ctx.fillText(name.length > 18 ? `${name.slice(0, 16)}…` : name, x + 20, nameY);

  // Score
  ctx.textAlign = 'right';
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 36px system-ui, -apple-system, sans-serif';
  const scoreText = state ? `${state.runs}/${state.wickets}` : '-';
  ctx.fillText(scoreText, x + w - 20, y + 46);

  // Overs
  ctx.fillStyle = '#94a3b8';
  ctx.font = '15px system-ui, -apple-system, sans-serif';
  const ovText = state ? `(${state.overs} ov)` : 'Yet to bat';
  ctx.fillText(ovText, x + w - 20, y + 74);

  // Top Performers Line inside Card
  const batCard = inn?.state?.battingCard || [];
  const topBat = [...batCard].sort((a, b) => (b.runs || 0) - (a.runs || 0))[0];

  const bowlCard = inn?.state?.bowlingCard || [];
  const topBowl = [...bowlCard].sort((a, b) => (b.wickets || 0) - (a.wickets || 0) || (a.runs || 0) - (b.runs || 0))[0];

  ctx.strokeStyle = 'rgba(255, 255, 255, 0.08)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(x + 18, y + 96);
  ctx.lineTo(x + w - 18, y + 96);
  ctx.stroke();

  ctx.textAlign = 'left';
  ctx.font = '13px system-ui, -apple-system, sans-serif';
  if (topBat && topBat.runs > 0) {
    ctx.fillStyle = '#fbbf24';
    const batText = `🏏 ${topBat.name.slice(0, 14)}: ${topBat.runs} (${topBat.balls || '-'})`;
    ctx.fillText(batText, x + 20, y + 124);
  } else {
    ctx.fillStyle = '#64748b';
    ctx.fillText('🏏 Innings complete', x + 20, y + 124);
  }

  if (topBowl && (topBowl.wickets > 0 || topBowl.overs > 0)) {
    ctx.fillStyle = '#38bdf8';
    const bowlText = `🎯 ${topBowl.name.slice(0, 14)}: ${topBowl.wickets}/${topBowl.runs} (${topBowl.overs})`;
    ctx.fillText(bowlText, x + 20, y + 150);
  } else {
    ctx.fillStyle = '#64748b';
    ctx.fillText('🎯 Regular bowling', x + 20, y + 150);
  }
}

function drawTrophyIcon(ctx, cx, cy) {
  ctx.save();
  ctx.translate(cx, cy);

  // Golden Trophy Glow
  drawRadialGlow(ctx, 0, 0, 80, 'rgba(245, 158, 11, 0.3)');

  // Golden Trophy Cup
  const cupGrad = ctx.createLinearGradient(-40, -40, 40, 40);
  cupGrad.addColorStop(0, '#fef08a');
  cupGrad.addColorStop(0.5, '#f59e0b');
  cupGrad.addColorStop(1, '#b45309');
  ctx.fillStyle = cupGrad;

  ctx.beginPath();
  ctx.moveTo(-40, -36);
  ctx.lineTo(40, -36);
  ctx.bezierCurveTo(38, 16, 20, 32, 0, 32);
  ctx.bezierCurveTo(-20, 32, -38, 16, -40, -36);
  ctx.fill();

  // Trophy Rim
  ctx.fillStyle = '#fde68a';
  roundRect(ctx, -44, -42, 88, 12, 6);
  ctx.fill();

  // Handles
  ctx.strokeStyle = '#d97706';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.arc(-42, -16, 16, Math.PI * 0.5, Math.PI * 1.5, false);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(42, -16, 16, Math.PI * 1.5, Math.PI * 0.5, false);
  ctx.stroke();

  // Stem & Base
  ctx.fillStyle = '#92400e';
  ctx.fillRect(-8, 32, 16, 20);
  ctx.fillStyle = '#f59e0b';
  roundRect(ctx, -32, 52, 64, 16, 6);
  ctx.fill();

  // Star in cup center
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(0, -6, 7, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

function drawLightBeam(ctx, x1, y1, x2, y2, color) {
  ctx.save();
  const g = ctx.createLinearGradient(x1, y1, x2, y2);
  g.addColorStop(0, color);
  g.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.moveTo(x1 - 40, y1);
  ctx.lineTo(x1 + 40, y1);
  ctx.lineTo(x2 + 200, y2);
  ctx.lineTo(x2 - 200, y2);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawRadialGlow(ctx, x, y, radius, color) {
  const g = ctx.createRadialGradient(x, y, 0, x, y, radius);
  g.addColorStop(0, color);
  g.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, Math.PI * 2);
  ctx.fill();
}

function roundRect(ctx, x, y, width, height, radius = 5) {
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + width - radius, y);
  ctx.quadraticCurveTo(x + width, y, x + width, y + radius);
  ctx.lineTo(x + width, y + height - radius);
  ctx.quadraticCurveTo(x + width, y + height, x + width - radius, y + height);
  ctx.lineTo(x + radius, y + height);
  ctx.quadraticCurveTo(x, y + height, x, y + height - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}
