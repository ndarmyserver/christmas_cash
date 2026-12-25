(() => {
  const $ = (selector) => document.querySelector(selector);
  const setupView = $('#setup-view');
  const pickView = $('#pick-view');
  const boardView = $('#board-view');
  const prizeList = $('#prize-list');
  const playerList = $('#player-list');
  const modal = $('#reveal-modal');
  const cash = (amount) => `$${Number(amount).toLocaleString('en-US', { maximumFractionDigits: 2 })}`;
  const cashExact = (amount) => `$${Number(amount).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  const state = {
    prizes: [{ amount: 200, count: 1 }, { amount: 100, count: 1 }, { amount: 50, count: 3 }, { amount: 20, count: 2 }, { amount: 10, count: 3 }, { amount: 5, count: 6 }],
    players: ['Robert Jr', 'Ellie', 'Smith', 'Johnny IV', 'Brooke', 'Grant Jr', 'Kate', 'Jamison', 'Addie', 'Robert', 'Johnny', 'Kelly', 'MorMor', 'Grandpa'], picks: [], cards: [], pickIndex: 0, nextNumber: 1, activePick: null, revealedNumbers: new Set(), isAdvancing: false, justFlipped: null
  };

  function escapeHtml(value) {
    return String(value).replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
  }
  function renderSettings() {
    prizeList.innerHTML = state.prizes.map((prize, index) => `
      <div class="prize-row" data-prize-index="${index}">
        <div><label for="amount-${index}">Amount</label><div class="input-wrap"><span>$</span><input id="amount-${index}" data-field="amount" type="number" min="0.01" step="0.01" value="${prize.amount}" aria-label="Prize amount"></div></div>
        <div><label for="count-${index}">How many</label><input id="count-${index}" data-field="count" type="number" min="0" step="1" value="${prize.count}" aria-label="Prize frequency"></div>
        <button class="remove-button" data-remove-prize="${index}" type="button" aria-label="Remove amount">×</button>
      </div>`).join('');
    playerList.innerHTML = state.players.map((name, index) => `
      <li class="player-row"><span class="player-index">${index + 1}</span><input data-player-index="${index}" type="text" maxlength="40" value="${escapeHtml(name)}" aria-label="Player ${index + 1} name"><button class="remove-button" data-remove-player="${index}" type="button" aria-label="Remove player" ${state.players.length === 1 ? 'disabled' : ''}>×</button></li>`).join('');
    $('#players-title').textContent = `Players (${state.players.length})`;
    validateSetup();
  }
  function validateSetup() {
    const total = state.prizes.reduce((sum, prize) => sum + (Number(prize.count) || 0), 0);
    const error = $('#prize-error');
    const invalidAmount = state.prizes.some((prize) => !Number.isFinite(Number(prize.amount)) || Number(prize.amount) <= 0);
    error.hidden = total <= 100 && !invalidAmount;
    error.textContent = total > 100 ? `Prize amounts total ${total}. The total must be 100 or less.` : (invalidAmount ? 'Each prize amount must be greater than $0.' : '');
    $('#begin-picks').disabled = total > 100 || invalidAmount || state.players.length === 0 || state.players.some((name) => !name.trim());
    const summaryIsValid = total <= 100 && !invalidAmount;
    if (summaryIsValid) {
      const configuredValue = state.prizes.reduce((sum, prize) => sum + Number(prize.amount) * Number(prize.count), 0);
      const poolValue = configuredValue + (100 - total);
      const fairOffer = poolValue / 100;
      $('#fair-offer').textContent = cashExact(fairOffer);
      $('#bank-expected').textContent = cashExact(fairOffer * state.players.length);
      $('#prize-pool').textContent = cashExact(poolValue);
      $('#bank-player-count').textContent = `Across ${state.players.length} ${state.players.length === 1 ? 'player' : 'players'}`;
      $('#expected-note').textContent = `The fair offer is the average value of one card. The bank expected payout is that amount multiplied by ${state.players.length} ${state.players.length === 1 ? 'player' : 'players'}, including players who share a number.`;
    } else {
      $('#fair-offer').textContent = '—';
      $('#bank-expected').textContent = '—';
      $('#prize-pool').textContent = '—';
      $('#bank-player-count').textContent = 'Fix prize setup to calculate';
      $('#expected-note').textContent = 'The fair offer and expected bank payout will update when the prize counts total 100 or fewer and all prize amounts are valid.';
    }
  }
  function show(view) {
    setupView.hidden = view !== 'setup'; pickView.hidden = view !== 'pick'; boardView.hidden = view !== 'board';
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }
  function renderPickView() {
    const current = state.players[state.pickIndex];
    $('#pick-title').textContent = current ? `${current}, pick a number` : 'All numbers are picked!';
    $('#deal-prizes').disabled = state.pickIndex < state.players.length;
    $('#pick-progress').innerHTML = state.players.map((name, index) => `<span class="progress-chip ${index < state.pickIndex ? 'done' : ''} ${index === state.pickIndex ? 'current' : ''}">${index < state.pickIndex ? '✓ ' : ''}${escapeHtml(name)}</span>`).join('');
    $('#pick-board').innerHTML = Array.from({ length: 100 }, (_, index) => {
      const number = index + 1;
      const names = state.picks.filter((pick) => pick.number === number).map((pick) => pick.name);
      return `<button class="number-card ${names.length ? 'picked' : ''}" type="button" data-pick-number="${number}"><span class="card-number">${number}</span>${names.length ? `<span class="card-names">${names.map(escapeHtml).join('<br>')}</span>` : ''}</button>`;
    }).join('');
  }
  function shuffle(array) {
    for (let i = array.length - 1; i > 0; i -= 1) { const j = Math.floor(Math.random() * (i + 1)); [array[i], array[j]] = [array[j], array[i]]; }
    return array;
  }
  function dealPrizes() {
    const amounts = [];
    state.prizes.forEach((prize) => { for (let i = 0; i < Number(prize.count); i += 1) amounts.push(Number(prize.amount)); });
    while (amounts.length < 100) amounts.push(1);
    shuffle(amounts);
    state.cards = amounts.map((amount, index) => ({ number: index + 1, amount }));
    state.nextNumber = 1;
    state.revealedNumbers = new Set();
    renderBoard(); show('board');
  }
  function renderBoard() {
    const namesForNumber = new Map();
    state.picks.forEach((pick) => namesForNumber.set(pick.number, [...(namesForNumber.get(pick.number) || []), pick.name]));
    $('#game-board').innerHTML = state.cards.map((card) => {
      const revealed = state.revealedNumbers.has(card.number);
      const names = namesForNumber.get(card.number) || [];
      return `<button class="number-card ${names.length ? 'picked' : ''} ${revealed ? 'flipped' : ''} ${state.justFlipped === card.number ? 'just-flipped' : ''}" type="button" data-reveal-number="${card.number}" aria-label="Number ${card.number}${revealed ? `, ${cash(card.amount)}` : ''}"><span class="card-number">${card.number}</span>${names.length ? `<span class="card-names">${names.map(escapeHtml).join('<br>')}</span>` : ''}${revealed ? `<span class="card-amount">${cash(card.amount)}</span>` : ''}</button>`;
    }).join('');
    const prizeCards = state.cards.filter((card) => card.amount > 1).sort((a, b) => b.amount - a.amount);
    const remainingPrizes = prizeCards.filter((card) => !state.revealedNumbers.has(card.number)).length;
    $('#amounts-list').innerHTML = prizeCards.map((card) => `<span class="amount-chip ${state.revealedNumbers.has(card.number) ? 'revealed' : ''}">${cash(card.amount)}</span>`).join('');
    $('#remaining-count').textContent = `${remainingPrizes} ${remainingPrizes === 1 ? 'prize' : 'prizes'} left`;
    const finished = state.revealedNumbers.size >= state.cards.length;
    $('#finish-banner').hidden = !finished;
    $('#board-title').textContent = finished ? 'Every card is revealed!' : 'Pick a card to reveal';
    const nextPickedNumber = state.picks.map((pick) => pick.number).filter((number) => number >= state.nextNumber).sort((a, b) => a - b)[0];
    $('#board-instruction').textContent = finished ? 'All 100 amounts have been revealed.' : (nextPickedNumber === state.nextNumber ? `Click player-picked card #${nextPickedNumber} to reveal the pick.` : `Click a card to flip through #${nextPickedNumber === undefined ? 100 : nextPickedNumber - 1}, then click the next player-picked card.`);
  }
  async function advanceTo(target) {
    if (modalOpen() || state.isAdvancing || state.revealedNumbers.size >= state.cards.length) return;
    state.isAdvancing = true;
    const nextPickedNumber = state.picks
      .map((pick) => pick.number)
      .filter((number) => number >= state.nextNumber)
      .sort((a, b) => a - b)[0];

    // Give the player-picked card its own click after the preceding run flips.
    if (nextPickedNumber === state.nextNumber) {
      if (target === nextPickedNumber) {
        const names = state.picks.filter((pick) => pick.number === nextPickedNumber).map((pick) => pick.name);
        state.isAdvancing = false;
        openReveal(nextPickedNumber, names);
      } else {
        state.isAdvancing = false;
      }
      return;
    }

    const end = nextPickedNumber === undefined ? 100 : nextPickedNumber - 1;
    for (let number = state.nextNumber; number <= end; number += 1) {
      state.revealedNumbers.add(number);
      state.nextNumber = number + 1;
      state.justFlipped = number;
      renderBoard();
      await new Promise((resolve) => window.setTimeout(resolve, 320));
    }
    state.justFlipped = null;
    state.isAdvancing = false;
    renderBoard();
  }
  function modalOpen() { return !modal.hidden; }
  function openReveal(number, names) {
    const hidden = state.cards.filter((card) => !state.revealedNumbers.has(card.number));
    const average = hidden.reduce((sum, card) => sum + card.amount, 0) / Math.max(1, hidden.length);
    state.activePick = { number, names };
    $('#modal-title').textContent = names.length === 1 ? names[0] : names.join(', ');
    $('#modal-description').textContent = `${names.length === 1 ? 'picked' : 'picked'} number ${number}`;
    $('#expected-payout').innerHTML = `Expected payout: <strong>${cash(average)}</strong> average across ${hidden.length} hidden ${hidden.length === 1 ? 'card' : 'cards'}.`;
    $('#modal-result').hidden = true;
    $('#modal-result').textContent = '';
    $('#reveal-button').hidden = false;
    $('#modal-close').hidden = true;
    modal.hidden = false;
    $('#reveal-button').focus();
  }
  function closeReveal() {
    if ($('#modal-close').hidden || !state.activePick) return;
    const revealedNumber = state.activePick.number;
    state.revealedNumbers.add(revealedNumber);
    state.nextNumber = revealedNumber + 1;
    state.justFlipped = revealedNumber;
    state.activePick = null;
    modal.hidden = true;
    renderBoard();
    window.setTimeout(() => {
      if (state.justFlipped === revealedNumber) { state.justFlipped = null; renderBoard(); }
    }, 340);
  }
  function launchConfetti() {
    const layer = $('#confetti-layer');
    const colors = ['#b73c3c', '#dfa83d', '#2c8058', '#f5df86', '#6eb49a'];
    for (let i = 0; i < 100; i += 1) {
      const piece = document.createElement('span'); piece.className = 'confetti-piece';
      piece.style.left = `${Math.random() * 100}%`; piece.style.background = colors[i % colors.length];
      piece.style.setProperty('--duration', `${2.2 + Math.random() * 1.8}s`); piece.style.setProperty('--drift', `${Math.random() * 240 - 120}px`); piece.style.setProperty('--rotation', `${Math.random() * 360}deg`);
      layer.append(piece); window.setTimeout(() => piece.remove(), 4300);
    }
  }
  function revealAmount() {
    if (!state.activePick) return;
    const card = state.cards[state.activePick.number - 1];
    $('#modal-result').textContent = cash(card.amount);
    $('#modal-result').hidden = false;
    $('#reveal-button').hidden = true;
    $('#modal-close').hidden = false;
    const topAmounts = [...new Set(state.cards.map((item) => item.amount))].sort((a, b) => b - a).slice(0, 2);
    if (topAmounts.includes(card.amount)) launchConfetti();
    $('#modal-close').focus();
  }
  function resetGame() {
    state.picks = []; state.cards = []; state.pickIndex = 0; state.nextNumber = 1; state.activePick = null; state.revealedNumbers = new Set(); state.isAdvancing = false; state.justFlipped = null;
    renderSettings(); show('setup');
  }

  $('#add-prize').addEventListener('click', () => { state.prizes.push({ amount: 25, count: 1 }); renderSettings(); });
  $('#add-player').addEventListener('click', () => { state.players.push(`Player ${state.players.length + 1}`); renderSettings(); });
  prizeList.addEventListener('input', (event) => {
    const row = event.target.closest('[data-prize-index]'); if (!row) return;
    const prize = state.prizes[Number(row.dataset.prizeIndex)];
    prize[event.target.dataset.field] = event.target.dataset.field === 'amount' ? Number(event.target.value) : Math.max(0, Math.floor(Number(event.target.value) || 0));
    validateSetup();
  });
  prizeList.addEventListener('click', (event) => {
    const button = event.target.closest('[data-remove-prize]'); if (!button) return;
    state.prizes.splice(Number(button.dataset.removePrize), 1); renderSettings();
  });
  playerList.addEventListener('input', (event) => {
    const input = event.target.closest('[data-player-index]'); if (!input) return;
    state.players[Number(input.dataset.playerIndex)] = input.value; validateSetup();
  });
  playerList.addEventListener('click', (event) => {
    const button = event.target.closest('[data-remove-player]'); if (!button || state.players.length <= 1) return;
    state.players.splice(Number(button.dataset.removePlayer), 1); renderSettings();
  });
  $('#begin-picks').addEventListener('click', () => { state.picks = []; state.pickIndex = 0; renderPickView(); show('pick'); });
  $('#back-to-settings').addEventListener('click', () => show('setup'));
  $('#pick-board').addEventListener('click', (event) => {
    const button = event.target.closest('[data-pick-number]'); if (!button || state.pickIndex >= state.players.length) return;
    state.picks.push({ name: state.players[state.pickIndex], number: Number(button.dataset.pickNumber) });
    state.pickIndex += 1; renderPickView();
  });
  $('#deal-prizes').addEventListener('click', dealPrizes);
  $('#game-board').addEventListener('click', (event) => { const button = event.target.closest('[data-reveal-number]'); if (button) advanceTo(Number(button.dataset.revealNumber)); });
  $('#reveal-button').addEventListener('click', revealAmount);
  $('#modal-close').addEventListener('click', closeReveal);
  modal.addEventListener('click', (event) => { if (event.target === modal) closeReveal(); });
  document.addEventListener('keydown', (event) => { if (event.key === 'Escape' && modalOpen()) closeReveal(); });
  $('#new-game').addEventListener('click', resetGame);
  $('#new-game-finish').addEventListener('click', resetGame);
  renderSettings();
})();
