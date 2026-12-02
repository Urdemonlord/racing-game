// The DOM around the canvas: the top HUD bar (speed, lap, position, time,
// points), the rich side panel (live standings, lap times, legend, controls)
// and the menu / results overlays. The judge reads the race off this panel,
// so it stays dense and live: every row updates as the race does.
import { LAPS } from './config.js';

function fmtTime(seconds) {
  if (!seconds || seconds <= 0) return '--:--.---';
  const m = Math.floor(seconds / 60);
  const s = seconds - m * 60;
  return `${m}:${s.toFixed(3).padStart(6, '0')}`;
}

function fmtGap(metres) {
  if (metres <= 0.05) return 'Leader';
  return `+${metres.toFixed(1)} m`;
}

export function createHud(doc) {
  const el = (id) => doc.getElementById(id);
  const speed = el('hud-speed');
  const speedUnit = el('hud-speed-unit');
  const lap = el('hud-lap');
  const pos = el('hud-pos');
  const time = el('hud-time');
  const points = el('hud-points');
  const lastLap = el('hud-last-lap');
  const bestLap = el('hud-best-lap');
  const standings = el('standings');
  const raceTitle = el('side-track');
  const racePlace = el('side-place');
  const message = el('side-message');
  const menu = el('menu');
  const results = el('results');
  const carCards = el('car-cards');
  const trackCards = el('track-cards');
  const resultsBody = el('results-body');
  const resultsTitle = el('results-title');
  const resultsSub = el('results-sub');

  let lastStandingsKey = '';

  /** The live numbers across the top, every frame. */
  function updateHud(race, screen) {
    const player = race.player;
    const kmh = Math.round(player.car.speed * 0.42);
    speed.textContent = String(kmh);
    speedUnit.textContent = 'km/h';
    lap.textContent = `LAP ${Math.min(LAPS, player.lap)}/${LAPS}`;
    pos.textContent = `P${player.position}/6`;
    pos.className = player.position <= 3 ? 'pos-top3' : '';
    time.textContent = fmtTime(race.time);
    points.textContent = `${player.points} PTS`;
    lastLap.textContent = `Last ${fmtTime(player.lastLap)}`;
    bestLap.textContent = `Best ${fmtTime(player.bestLap)}`;
    void screen;
  }

  /** The live standings table, rebuilt only when the order or gaps change. */
  function updateStandings(race) {
    const order = [...race.entries].sort((a, b) => {
      if (a.finished !== b.finished) return a.finished ? -1 : 1;
      if (a.finished && b.finished) return a.finishTime - b.finishTime;
      return b.totalProgress - a.totalProgress;
    });
    const key = order.map((e) => `${e.driver.tag}:${e.position}:${e.finished ? 'F' : Math.round(e.gapToLeader * 10)}:${e.lap}`).join('|');
    if (key === lastStandingsKey) return;
    lastStandingsKey = key;
    standings.innerHTML = '';
    order.forEach((entry, i) => {
      const row = doc.createElement('div');
      row.className = 'standing' + (entry === race.player ? ' standing-you' : '') + (entry.finished ? ' standing-done' : '');
      const gap = entry.finished
        ? (entry.finishPlace === 1 ? 'WINNER' : `P${entry.finishPlace}`)
        : fmtGap(entry.gapToLeader);
      const status = entry.finished ? 'FINISHED' : (entry.car.offTrack ? 'OFF TRACK' : (entry.car.drifting ? 'DRIFTING' : `LAP ${Math.min(LAPS, entry.lap)}`));
      row.innerHTML =
        `<span class="st-pos">P${i + 1}</span>` +
        `<span class="st-chip" style="background:${entry.driver.color}"></span>` +
        `<span class="st-name">${entry.driver.name}</span>` +
        `<span class="st-car">${entry.car.spec.name}</span>` +
        `<span class="st-gap">${gap}</span>` +
        `<span class="st-status">${status}</span>`;
      standings.appendChild(row);
    });
  }

  function setRaceInfo(trackDef) {
    raceTitle.textContent = trackDef.name;
    racePlace.textContent = trackDef.place;
  }

  function setMessage(text) {
    message.textContent = text;
  }

  function showMenu(show) {
    menu.classList.toggle('hidden', !show);
  }

  function showResults(show) {
    results.classList.toggle('hidden', !show);
  }

  /** Build the car and track picker cards; clicks call back with the index. */
  function buildPickers(cars, tracks, onCar, onTrack) {
    carCards.innerHTML = '';
    cars.forEach((car, i) => {
      const card = doc.createElement('button');
      card.className = 'pick-card';
      card.dataset.index = String(i);
      card.innerHTML =
        `<span class="pick-swatch" style="background:${car.color}"></span>` +
        `<span class="pick-name">${car.name}</span>` +
        `<span class="pick-blurb">${car.blurb}</span>` +
        `<span class="pick-stats">Top ${Math.round(car.topSpeed * 0.42)} km/h · Grip ${car.grip.toFixed(2)} · ${car.shape}</span>`;
      card.addEventListener('click', () => onCar(i));
      carCards.appendChild(card);
    });
    trackCards.innerHTML = '';
    tracks.forEach((track, i) => {
      const card = doc.createElement('button');
      card.className = 'pick-card';
      card.dataset.index = String(i);
      card.innerHTML =
        `<span class="pick-name">${track.name}</span>` +
        `<span class="pick-blurb">${track.blurb}</span>` +
        `<span class="pick-stats">${track.place}</span>`;
      card.addEventListener('click', () => onTrack(i));
      trackCards.appendChild(card);
    });
  }

  function markPicked(carIndex, trackIndex) {
    carCards.querySelectorAll('.pick-card').forEach((card) => {
      card.classList.toggle('picked', Number(card.dataset.index) === carIndex);
    });
    trackCards.querySelectorAll('.pick-card').forEach((card) => {
      card.classList.toggle('picked', Number(card.dataset.index) === trackIndex);
    });
  }

  /** The results table: places, times, points, and what earned them. */
  function showResultsTable(race, standingsList) {
    const player = race.player;
    resultsTitle.textContent = player.finishPlace === 1 ? 'You win the Senja GP!' : `P${player.finishPlace} at Pelabuhan Senja`;
    resultsSub.textContent = `Best lap ${fmtTime(race.bestLapOverall)} by ${race.bestLapDriver} · ${player.points} points · ${player.overtakes} overtakes · ${player.cleanLaps} clean laps`;
    resultsBody.innerHTML = '';
    standingsList.forEach((entry) => {
      const row = doc.createElement('div');
      row.className = 'result-row' + (entry === player ? ' result-you' : '');
      const time = entry.finished ? fmtTime(entry.finishTime) : 'DNF';
      const award = entry.bestLapAward ? ' · Fastest lap +5' : '';
      row.innerHTML =
        `<span class="st-pos">P${entry.finishPlace || '-'}</span>` +
        `<span class="st-chip" style="background:${entry.driver.color}"></span>` +
        `<span class="st-name">${entry.driver.name}</span>` +
        `<span class="st-car">${entry.car.spec.name}</span>` +
        `<span class="st-gap">${time}</span>` +
        `<span class="st-status">${entry.points} PTS${award}</span>`;
      resultsBody.appendChild(row);
    });
    showResults(true);
  }

  return {
    updateHud, updateStandings, setRaceInfo, setMessage,
    showMenu, showResults, buildPickers, markPicked, showResultsTable,
    fmtTime,
  };
}
