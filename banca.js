'use strict';

const storageKey = 'vmsharp-banca-v1';
const currency = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
const outcomes = { open: 'Em aberto', won: 'Ganha', lost: 'Perdida', void: 'Anulada' };
const get = id => document.getElementById(id);
const format = cents => currency.format(cents / 100);
let state = { initial: 0, bets: [] };

function announce(message) {
    get('status').textContent = message;
}

try {
    const saved = localStorage.getItem(storageKey);
    if (saved) state = JSON.parse(saved);
} catch {
    announce('O navegador não conseguiu ler os dados salvos.');
}

function payout(bet) {
    if (bet.outcome === 'lost') return -bet.stake;
    if (bet.outcome === 'won') return Math.round(bet.stake * bet.odds / 100) - bet.stake;
    return 0;
}

function save(next, message) {
    try {
        localStorage.setItem(storageKey, JSON.stringify(next));
    } catch {
        announce('O navegador não conseguiu salvar esta alteração.');
        return false;
    }
    state = next;
    render();
    announce(message);
    return true;
}

function updateBets(bets, message) {
    return save({ ...state, bets }, message);
}

function makeCell(row, text) {
    const cell = row.insertCell();
    cell.textContent = text;
    return cell;
}

function entryAmount() {
    const percent = get('entry-percent');
    if (!percent.validity.valid || !Number.isFinite(percent.valueAsNumber)) return 0;
    const hundredths = Math.round(percent.valueAsNumber * 100);
    return Math.min(99999999900, Math.floor(Math.max(0, bankroll().available) * hundredths / 10000));
}

function renderEntryAmount() {
    const amount = entryAmount();
    get('entry-amount').textContent = format(amount);
    get('use-entry').disabled = amount < 1;
}

function bankroll() {
    const profit = state.bets.reduce((sum, bet) => sum + payout(bet), 0);
    const exposure = state.bets.reduce((sum, bet) => sum + (bet.outcome === 'open' ? bet.stake : 0), 0);
    return { profit, exposure, available: state.initial + profit - exposure };
}

function render() {
    const { profit, exposure, available } = bankroll();
    renderEntryAmount();
    get('available').textContent = format(available);
    get('available').classList.toggle('negative', available < 0);
    get('exposure').textContent = format(exposure);
    get('profit').textContent = format(profit);
    get('profit').classList.toggle('negative', profit < 0);
    get('empty').hidden = state.bets.length > 0;
    get('history').hidden = state.bets.length === 0;

    const body = get('bets');
    body.replaceChildren();
    for (const [index, bet] of state.bets.entries()) {
        const row = body.insertRow();
        makeCell(row, bet.description);
        makeCell(row, format(bet.stake));
        makeCell(row, (bet.odds / 100).toFixed(2).replace('.', ','));
        const result = document.createElement('select');
        result.setAttribute('aria-label', 'Resultado de ' + bet.description);
        for (const [value, label] of Object.entries(outcomes)) {
            result.add(new Option(label, value, false, bet.outcome === value));
        }
        result.addEventListener('change', () => {
            const bets = state.bets.map((entry, position) => position === index ? { ...entry, outcome: result.value } : entry);
            if (!updateBets(bets, 'Resultado atualizado.')) result.value = bet.outcome;
        });
        makeCell(row, '').append(result);
        makeCell(row, bet.outcome === 'open' ? '—' : format(payout(bet)));
        const remove = document.createElement('button');
        remove.className = 'secondary';
        remove.type = 'button';
        remove.textContent = 'Excluir';
        remove.setAttribute('aria-label', 'Excluir ' + bet.description);
        remove.addEventListener('click', () => {
            if (confirm('Excluir o registro de ' + bet.description + '?')) {
                updateBets(state.bets.filter((_, position) => position !== index), 'Aposta excluída.');
            }
        });
        makeCell(row, '').append(remove);
    }
}

get('initial').value = (state.initial / 100).toFixed(2);
get('balance-form').addEventListener('submit', event => {
    event.preventDefault();
    const initial = Math.round(get('initial').valueAsNumber * 100);
    save({ ...state, initial }, 'Saldo inicial salvo.');
});
get('bet-form').addEventListener('submit', event => {
    event.preventDefault();
    const form = event.currentTarget;
    const description = form.elements.description.value.trim();
    if (!description) {
        announce('Preencha a descrição da aposta.');
        form.elements.description.focus();
        return;
    }
    const stake = Math.round(form.elements.stake.valueAsNumber * 100);
    const odds = Math.round(form.elements.odds.valueAsNumber * 100);
    const bet = { description, stake, odds, outcome: 'open' };
    if (updateBets([bet, ...state.bets], 'Aposta registrada.')) form.reset();
});

get('entry-percent').addEventListener('input', renderEntryAmount);
get('use-entry').addEventListener('click', () => {
    const stake = get('bet-form').elements.stake;
    stake.value = (entryAmount() / 100).toFixed(2);
    stake.focus();
});

render();
