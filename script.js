/**
 * FADEOUT: Tactical Tic-Tac-Toe
 * Developer: RA Games
 *
 * Fading Mechanic: Each player can only have 3 pieces on the board.
 * On the 4th placement, the oldest piece disappears.
 *
 * AI Difficulties:
 *  Easy   — mostly random moves, ~20% smart play. Very beatable.
 *  Medium — mix of random + strategic. Beatable with focus.
 *  Hard   — full minimax with fading simulation. Near-unbeatable.
 */

(function () {
  'use strict';

  // ── WIN COMBINATIONS ──
  const WINS = [
    [0,1,2],[3,4,5],[6,7,8],
    [0,3,6],[1,4,7],[2,5,8],
    [0,4,8],[2,4,6]
  ];

  // ── DOM REFS ──
  const menuScreen   = document.getElementById('menu-screen');
  const gameScreen   = document.getElementById('game-screen');
  const winOverlay   = document.getElementById('win-overlay');
  const boardEl      = document.getElementById('board');
  const cells        = document.querySelectorAll('.cell');
  const scoreXEl     = document.getElementById('score-x');
  const scoreOEl     = document.getElementById('score-o');
  const nameXEl      = document.getElementById('name-x');
  const nameOEl      = document.getElementById('name-o');
  const pcX          = document.getElementById('pc-x');
  const pcO          = document.getElementById('pc-o');
  const roundBadge   = document.getElementById('round-badge');
  const statusText   = document.getElementById('status-text');
  const winSymbol    = document.getElementById('win-symbol');
  const winTitle     = document.getElementById('win-title');
  const winSub       = document.getElementById('win-sub');
  const diffSection  = document.getElementById('diff-section');

  // ── GAME STATE ──
  let mode       = 'ai';
  let difficulty = 'medium';
  let board, currentPlayer, isActive;
  let xMoves, oMoves;
  let scores, round;
  let aiTimer = null;

  // ═══════════════════════════════
  //  STARFIELD
  // ═══════════════════════════════
  const sfCanvas = document.getElementById('starfield');
  const sfCtx    = sfCanvas.getContext('2d');
  let stars = [];

  function resizeSF() {
    sfCanvas.width  = window.innerWidth;
    sfCanvas.height = window.innerHeight;
  }
  function initStars() {
    stars = [];
    for (let i = 0; i < 130; i++) {
      stars.push({
        x: Math.random() * sfCanvas.width,
        y: Math.random() * sfCanvas.height,
        r: Math.random() * 1.3 + 0.3,
        phase: Math.random() * Math.PI * 2,
        speed: Math.random() * 0.4 + 0.1
      });
    }
  }
  function animStars() {
    sfCtx.clearRect(0, 0, sfCanvas.width, sfCanvas.height);
    const t = Date.now() * 0.001;
    stars.forEach(s => {
      const a = 0.12 + Math.abs(Math.sin(s.phase + t * s.speed)) * 0.55;
      sfCtx.beginPath();
      sfCtx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
      sfCtx.fillStyle = `rgba(190, 215, 255, ${a})`;
      sfCtx.fill();
    });
    requestAnimationFrame(animStars);
  }
  resizeSF(); initStars(); animStars();
  window.addEventListener('resize', () => { resizeSF(); initStars(); });

  // ═══════════════════════════════
  //  PARTICLE FX
  // ═══════════════════════════════
  const pfxCanvas = document.getElementById('pfx');
  const pfxCtx    = pfxCanvas.getContext('2d');
  let particles = [];

  function resizePfx() {
    pfxCanvas.width  = window.innerWidth;
    pfxCanvas.height = window.innerHeight;
  }
  resizePfx();
  window.addEventListener('resize', resizePfx);

  function spawnParticles(x, y, color) {
    for (let i = 0; i < 52; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = Math.random() * 7 + 2;
      particles.push({
        x, y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 1.5,
        r: Math.random() * 4 + 1.5,
        a: 1, color
      });
    }
  }
  function animParticles() {
    pfxCtx.clearRect(0, 0, pfxCanvas.width, pfxCanvas.height);
    particles = particles.filter(p => p.a > 0.02);
    particles.forEach(p => {
      p.x += p.vx; p.y += p.vy;
      p.vy += 0.14; p.vx *= 0.97;
      p.a  -= 0.022;
      pfxCtx.beginPath();
      pfxCtx.arc(p.x, p.y, p.r * p.a, 0, Math.PI * 2);
      pfxCtx.fillStyle = p.color.replace(')', `, ${p.a})`).replace('rgb', 'rgba');
      pfxCtx.fill();
    });
    requestAnimationFrame(animParticles);
  }
  animParticles();

  // ═══════════════════════════════
  //  SCREEN MANAGEMENT
  // ═══════════════════════════════
  function showScreen(el) {
    [menuScreen, gameScreen].forEach(s => s.classList.add('hidden'));
    el.classList.remove('hidden');
  }

  // ═══════════════════════════════
  //  MENU EVENTS
  // ═══════════════════════════════
  document.getElementById('btn-vs-ai').addEventListener('click', () => {
    mode = 'ai';
    nameXEl.textContent = 'Player';
    nameOEl.textContent = 'CPU';
    diffSection.style.display = '';
    startGame();
  });

  document.getElementById('btn-vs-player').addEventListener('click', () => {
    mode = 'pvp';
    nameXEl.textContent = 'Player 1';
    nameOEl.textContent = 'Player 2';
    diffSection.style.display = 'none';
    startGame();
  });

  document.querySelectorAll('.diff-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.diff-btn').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      difficulty = btn.dataset.diff;
    });
  });

  document.getElementById('btn-home').addEventListener('click', goToMenu);
  document.getElementById('btn-restart').addEventListener('click', resetRound);
  document.getElementById('btn-next').addEventListener('click', () => {
    winOverlay.classList.remove('show');
    setTimeout(resetRound, 260);
  });
  document.getElementById('btn-menu-from-win').addEventListener('click', goToMenu);

  function goToMenu() {
    clearTimeout(aiTimer);
    winOverlay.classList.remove('show');
    showScreen(menuScreen);
  }

  // ═══════════════════════════════
  //  GAME FLOW
  // ═══════════════════════════════
  function startGame() {
    scores = { X: 0, O: 0 };
    round  = 1;
    scoreXEl.textContent = '0';
    scoreOEl.textContent = '0';
    roundBadge.textContent = 'R1';
    showScreen(gameScreen);
    resetRound();
  }

  function resetRound() {
    clearTimeout(aiTimer);
    board         = Array(9).fill('');
    currentPlayer = 'X';
    isActive      = true;
    xMoves        = [];
    oMoves        = [];
    cells.forEach(c => {
      c.textContent = '';
      c.className   = 'cell';
    });
    updateHUD();
  }

  function updateHUD() {
    pcX.className = 'player-card x-card' + (currentPlayer === 'X' ? ' active-x' : '');
    pcO.className = 'player-card o-card' + (currentPlayer === 'O' ? ' active-o' : '');

    if (mode === 'ai') {
      statusText.textContent = currentPlayer === 'X' ? 'Your turn' : 'CPU thinking…';
    } else {
      statusText.textContent = `Player ${currentPlayer}'s turn`;
    }
  }

  // ═══════════════════════════════
  //  PLACE A PIECE
  // ═══════════════════════════════
  function makeMove(cell, idx) {
    if (board[idx] !== '' || !isActive) return;

    const hist = currentPlayer === 'X' ? xMoves : oMoves;

    // Remove oldest piece if at cap
    if (hist.length === 3) {
      const old   = hist.shift();
      board[old]  = '';
      const oldCell = document.querySelector(`[data-i="${old}"]`);
      oldCell.textContent = '';
      oldCell.className   = 'cell';
    }

    // Place new piece
    board[idx]    = currentPlayer;
    hist.push(idx);
    cell.textContent = currentPlayer;
    cell.classList.add(currentPlayer === 'X' ? 'x-mark' : 'o-mark', 'taken');

    // Mark the next-to-fade piece
    if (hist.length === 3) {
      document.querySelector(`[data-i="${hist[0]}"]`).classList.add('fading');
    }

    // Ripple effect
    addRipple(cell);

    if (checkResult()) return;

    // Switch turn
    currentPlayer = currentPlayer === 'X' ? 'O' : 'X';
    updateHUD();

    if (mode === 'ai' && currentPlayer === 'O' && isActive) {
      const delay = difficulty === 'easy' ? 700 : difficulty === 'medium' ? 480 : 320;
      aiTimer = setTimeout(doAIMove, delay);
    }
  }

  function addRipple(cell) {
    const rip   = document.createElement('span');
    const color = currentPlayer === 'X'
      ? 'rgba(0,229,200,.35)' : 'rgba(255,77,109,.35)';
    const sz    = cell.offsetWidth * 2.5;
    rip.className = 'ripple';
    rip.style.cssText = `
      width:${sz}px; height:${sz}px;
      background:${color};
      left:${(cell.offsetWidth - sz) / 2}px;
      top:${(cell.offsetHeight - sz) / 2}px;
    `;
    cell.appendChild(rip);
    setTimeout(() => rip.remove(), 520);
  }

  // ═══════════════════════════════
  //  WIN / DRAW CHECK
  // ═══════════════════════════════
  function checkResult() {
    for (const w of WINS) {
      const [a, b, c] = w;
      if (board[a] && board[a] === board[b] && board[b] === board[c]) {
        isActive = false;
        const winner = board[a];

        w.forEach(i => {
          const wc = document.querySelector(`[data-i="${i}"]`);
          wc.classList.add('winner');
          wc.classList.remove('fading');
        });
        cells.forEach(c => c.classList.remove('fading'));

        // Update score
        scores[winner]++;
        scoreXEl.textContent = scores.X;
        scoreOEl.textContent = scores.O;
        round++;
        roundBadge.textContent = `R${round}`;

        // Particles from board centre
        const rect = boardEl.getBoundingClientRect();
        spawnParticles(
          rect.left + rect.width  / 2,
          rect.top  + rect.height / 2,
          winner === 'X' ? 'rgb(0,229,200)' : 'rgb(255,77,109)'
        );

        // Win overlay
        const wName = winner === 'X'
          ? (mode === 'ai' ? 'Player'    : 'Player 1')
          : (mode === 'ai' ? 'CPU'       : 'Player 2');

        winSymbol.textContent = winner;
        winSymbol.className   = 'win-symbol ' + (winner === 'X' ? 'x-win' : 'o-win');
        winTitle.textContent  = `${wName} Wins!`;
        winSub.textContent    = winner === 'O' && mode === 'ai'
          ? 'The CPU outplayed you this time!'
          : randomQuote();

        setTimeout(() => winOverlay.classList.add('show'), 650);
        return true;
      }
    }
    return false;
  }

  const WIN_QUOTES = [
    'Excellent strategy!', 'Well played!',
    'Tactical genius!',    'Flawless execution!',
    'Impressive moves!',   'You outsmarted the board!'
  ];
  function randomQuote() {
    return WIN_QUOTES[Math.floor(Math.random() * WIN_QUOTES.length)];
  }

  // ═══════════════════════════════
  //  AI — THREE SKILL LEVELS
  // ═══════════════════════════════

  /**
   * EASY
   *   70% pure random, 30% picks a winning move if it exists (opportunistic).
   *   Never blocks the player deliberately. Very beatable.
   *
   * MEDIUM
   *   Will always take an immediate win.
   *   Will block an immediate player win 60% of the time.
   *   Otherwise picks randomly.
   *   Beatable with consistent pressure.
   *
   * HARD
   *   Full minimax with fading simulation, depth up to 7.
   *   Plays optimally — hardest to beat without thinking like the AI.
   */
  function doAIMove() {
    if (!isActive || currentPlayer !== 'O') return;

    let chosenIdx = -1;

    if (difficulty === 'easy') {
      chosenIdx = easyMove();
    } else if (difficulty === 'medium') {
      chosenIdx = mediumMove();
    } else {
      chosenIdx = hardMove();
    }

    if (chosenIdx >= 0) {
      makeMove(document.querySelector(`[data-i="${chosenIdx}"]`), chosenIdx);
    }
  }

  /* ── EASY: mostly random ── */
  function easyMove() {
    const empty = getEmpty(board);
    // 30% chance: grab a winning move if one exists, otherwise random
    if (Math.random() < 0.30) {
      const win = findImmediateWin(board, oMoves, 'O');
      if (win >= 0) return win;
    }
    return empty[Math.floor(Math.random() * empty.length)];
  }

  /* ── MEDIUM: opportunistic & occasional block ── */
  function mediumMove() {
    // Always take a win
    const win = findImmediateWin(board, oMoves, 'O');
    if (win >= 0) return win;

    // Block player win 60% of the time
    if (Math.random() < 0.60) {
      const block = findImmediateWin(board, xMoves, 'X');
      if (block >= 0) return block;
    }

    // Otherwise random
    const empty = getEmpty(board);
    return empty[Math.floor(Math.random() * empty.length)];
  }

  /**
   * findImmediateWin: checks if placing for `player` on any empty cell
   * (after applying the fading mechanic for that player's hist) gives
   * an immediate win. Returns the index or -1.
   */
  function findImmediateWin(curBoard, hist, player) {
    for (const i of getEmpty(curBoard)) {
      const tb = [...curBoard];
      const th = [...hist];
      if (th.length === 3) tb[th.shift()] = '';
      tb[i] = player;
      if (winSim(tb, player)) return i;
    }
    return -1;
  }

  /* ── HARD: minimax with fading ── */
  function hardMove() {
    let bestScore = -Infinity;
    let bestIdx   = -1;
    const MAX_DEPTH = 7;

    for (const i of getEmpty(board)) {
      const tb = [...board];
      const to = [...oMoves];
      const tx = [...xMoves];
      if (to.length === 3) tb[to.shift()] = '';
      tb[i] = 'O';
      to.push(i);

      const score = minimax(tb, tx, to, 0, false, MAX_DEPTH);
      if (score > bestScore) {
        bestScore = score;
        bestIdx   = i;
      }
    }
    return bestIdx;
  }

  function minimax(state, xH, oH, depth, isMaximising, maxDepth) {
    if (winSim(state, 'O')) return 10 - depth;
    if (winSim(state, 'X')) return depth - 10;

    const empty = getEmpty(state);
    if (empty.length === 0 || depth >= maxDepth) return 0;

    if (isMaximising) {
      let best = -Infinity;
      for (const i of empty) {
        const ns = [...state];
        const no = [...oH];
        if (no.length === 3) ns[no.shift()] = '';
        ns[i] = 'O'; no.push(i);
        best = Math.max(best, minimax(ns, xH, no, depth + 1, false, maxDepth));
      }
      return best;
    } else {
      let best = Infinity;
      for (const i of empty) {
        const ns = [...state];
        const nx = [...xH];
        if (nx.length === 3) ns[nx.shift()] = '';
        ns[i] = 'X'; nx.push(i);
        best = Math.min(best, minimax(ns, nx, oH, depth + 1, true, maxDepth));
      }
      return best;
    }
  }

  function winSim(b, p) {
    return WINS.some(w => w.every(i => b[i] === p));
  }
  function getEmpty(b) {
    return b.reduce((acc, v, i) => (v === '' ? [...acc, i] : acc), []);
  }

  // ═══════════════════════════════
  //  CELL CLICK HANDLER
  // ═══════════════════════════════
  cells.forEach(cell => {
    cell.addEventListener('click', () => {
      if (!isActive) return;
      if (mode === 'ai' && currentPlayer === 'O') return;
      makeMove(cell, parseInt(cell.dataset.i));
    });
  });

  // ═══════════════════════════════
  //  POKI PAUSE / RESUME
  // ═══════════════════════════════
  window.addEventListener('blur', () => {
    clearTimeout(aiTimer);
  });
  window.addEventListener('focus', () => {
    if (mode === 'ai' && currentPlayer === 'O' && isActive) {
      const delay = difficulty === 'easy' ? 700 : difficulty === 'medium' ? 480 : 320;
      aiTimer = setTimeout(doAIMove, delay);
    }
  });

  // ── INIT ──
  showScreen(menuScreen);

})();
