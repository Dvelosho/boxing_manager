/**
 * Playback for a completed match round_log (Django templates + vanilla JS).
 */
(function () {
  const dataEl = document.getElementById("fight-data");
  if (!dataEl) return;

  let fight;
  try {
    fight = JSON.parse(dataEl.textContent);
  } catch (err) {
    console.error("fight data parse error", err);
    return;
  }

  const idA = fight.boxer_a.id;
  const idB = fight.boxer_b.id;
  const maxHpA = (fight.fight_stats && fight.fight_stats.a && fight.fight_stats.a.max_hp) || 100;
  const maxHpB = (fight.fight_stats && fight.fight_stats.b && fight.fight_stats.b.max_hp) || 100;
  const maxEnA = (fight.fight_stats && fight.fight_stats.a && fight.fight_stats.a.max_energy) || 100;
  const maxEnB = (fight.fight_stats && fight.fight_stats.b && fight.fight_stats.b.max_energy) || 100;

  const els = {
    round: document.getElementById("round-indicator"),
    log: document.getElementById("event-log"),
    hpA: document.getElementById("hp-a"),
    hpB: document.getElementById("hp-b"),
    enA: document.getElementById("energy-a"),
    enB: document.getElementById("energy-b"),
    hpAText: document.getElementById("hp-a-text"),
    hpBText: document.getElementById("hp-b-text"),
    landedA: document.getElementById("stat-landed-a"),
    landedB: document.getElementById("stat-landed-b"),
    thrownA: document.getElementById("stat-thrown-a"),
    thrownB: document.getElementById("stat-thrown-b"),
    kdA: document.getElementById("stat-kd-a"),
    kdB: document.getElementById("stat-kd-b"),
    fighterA: document.getElementById("fighter-a"),
    fighterB: document.getElementById("fighter-b"),
    flash: document.getElementById("ring-flash"),
    finalBox: document.getElementById("final-result"),
    finalText: document.getElementById("final-text"),
    finalChauch: document.getElementById("final-chauch"),
    btnPlay: document.getElementById("btn-play"),
    btnPause: document.getElementById("btn-pause"),
    btnSkip: document.getElementById("btn-skip"),
  };

  const state = {
    playing: false,
    roundIdx: 0,
    eventIdx: 0,
    timer: null,
    thrown: { [idA]: 0, [idB]: 0 },
    landed: { [idA]: 0, [idB]: 0 },
    kd: { [idA]: 0, [idB]: 0 },
    done: false,
  };

  function setBar(el, textEl, value, max, label) {
    const pct = Math.max(0, Math.min(100, (value / max) * 100));
    el.style.width = pct.toFixed(1) + "%";
    if (textEl) textEl.textContent = label + " " + Math.round(value);
  }

  function flashRing() {
    els.flash.classList.add("flash");
    setTimeout(function () {
      els.flash.classList.remove("flash");
    }, 120);
  }

  function pulseFighter(attackerId, kind) {
    const node = attackerId === idA ? els.fighterA : els.fighterB;
    const other = attackerId === idA ? els.fighterB : els.fighterA;
    node.classList.remove("punch", "hit", "down");
    other.classList.remove("punch", "hit", "down");
    void node.offsetWidth;
    if (kind === "punch") {
      node.classList.add("punch");
    } else if (kind === "hit") {
      node.classList.add("punch");
      other.classList.add("hit");
      flashRing();
    } else if (kind === "knockdown") {
      node.classList.add("punch");
      other.classList.add("down");
      flashRing();
    }
  }

  function appendLog(text, cls) {
    const li = document.createElement("li");
    if (cls) li.className = cls;
    li.textContent = text;
    els.log.appendChild(li);
    els.log.scrollTop = els.log.scrollHeight;
  }

  function updateLiveStats() {
    els.thrownA.textContent = String(state.thrown[idA]);
    els.thrownB.textContent = String(state.thrown[idB]);
    els.landedA.textContent = String(state.landed[idA]);
    els.landedB.textContent = String(state.landed[idB]);
    els.kdA.textContent = String(state.kd[idA]);
    els.kdB.textContent = String(state.kd[idB]);
  }

  function applyEvent(evt) {
    if (evt.type === "miss" || evt.type === "hit" || evt.type === "knockdown") {
      state.thrown[evt.attacker_id] = (state.thrown[evt.attacker_id] || 0) + 1;
    }
    if (evt.type === "hit" || evt.type === "knockdown") {
      state.landed[evt.attacker_id] = (state.landed[evt.attacker_id] || 0) + 1;
      if (typeof evt.hp_a === "number") {
        setBar(els.hpA, els.hpAText, evt.hp_a, maxHpA, "HP");
        setBar(els.hpB, els.hpBText, evt.hp_b, maxHpB, "HP");
        setBar(els.enA, null, evt.energy_a, maxEnA, "");
        setBar(els.enB, null, evt.energy_b, maxEnB, "");
      }
      pulseFighter(evt.attacker_id, evt.type === "knockdown" ? "knockdown" : "hit");
    } else if (evt.type === "miss") {
      pulseFighter(evt.attacker_id, "punch");
    }
    if (evt.type === "knockdown") {
      // defender took the KD
      const def = evt.defender_id;
      // count KD against the defender (fallen)
      // fight_stats tracks attacker KD scored — mirror that: KD A = knockdowns scored by A
      state.kd[evt.attacker_id] = (state.kd[evt.attacker_id] || 0) + 1;
      appendLog(evt.text, "evt-knockdown");
    } else if (evt.type === "stoppage") {
      appendLog(evt.text, "evt-stoppage");
    } else {
      appendLog(evt.text || evt.type, evt.type === "fatigue" ? "evt-fatigue" : "");
    }
    updateLiveStats();
  }

  function applySnapshot(snap) {
    if (!snap) return;
    setBar(els.hpA, els.hpAText, snap.a.hp, snap.a.max_hp || maxHpA, "HP");
    setBar(els.hpB, els.hpBText, snap.b.hp, snap.b.max_hp || maxHpB, "HP");
    setBar(els.enA, null, snap.a.energy, snap.a.max_energy || maxEnA, "");
    setBar(els.enB, null, snap.b.energy, snap.b.max_energy || maxEnB, "");
    state.thrown[idA] = snap.a.punches_thrown;
    state.thrown[idB] = snap.b.punches_thrown;
    state.landed[idA] = snap.a.punches_landed;
    state.landed[idB] = snap.b.punches_landed;
    state.kd[idA] = snap.a.knockdowns;
    state.kd[idB] = snap.b.knockdowns;
    updateLiveStats();
  }

  function showFinal() {
    state.done = true;
    state.playing = false;
    if (state.timer) {
      clearTimeout(state.timer);
      state.timer = null;
    }
    // Jump to last snapshot
    const rounds = fight.round_log || [];
    if (rounds.length) {
      applySnapshot(rounds[rounds.length - 1].snapshot);
    }
    els.finalBox.hidden = false;
    let text;
    if (fight.result_method === "draw") {
      text = "Empate (" + fight.score_a + "–" + fight.score_b + ").";
    } else if (fight.winner_name) {
      text =
        fight.winner_name +
        " gana por " +
        fight.result_method_display +
        " (" +
        fight.score_a +
        "–" +
        fight.score_b +
        ").";
    } else {
      text = "Combate finalizado.";
    }
    els.finalText.textContent = text;
    if (fight.chauch_awarded && fight.chauch_awarded !== "0.00") {
      els.finalChauch.textContent = "+" + fight.chauch_awarded + " Chauch al manager del ganador.";
    } else {
      els.finalChauch.textContent = "";
    }
    els.round.textContent = "Final";
  }

  function step() {
    if (state.done) return;
    const rounds = fight.round_log || [];
    if (state.roundIdx >= rounds.length) {
      showFinal();
      return;
    }
    const round = rounds[state.roundIdx];
    const events = round.events || [];

    if (state.eventIdx === 0) {
      els.round.textContent = "Asalto " + round.round;
      appendLog("— Asalto " + round.round + " —", "evt-round");
    }

    if (state.eventIdx < events.length) {
      applyEvent(events[state.eventIdx]);
      state.eventIdx += 1;
    } else {
      applySnapshot(round.snapshot);
      state.roundIdx += 1;
      state.eventIdx = 0;
    }

    if (state.playing) {
      const delay = state.eventIdx === 0 ? 500 : 280;
      state.timer = setTimeout(step, delay);
    }
  }

  function play() {
    if (state.done) return;
    state.playing = true;
    step();
  }

  function pause() {
    state.playing = false;
    if (state.timer) {
      clearTimeout(state.timer);
      state.timer = null;
    }
  }

  function skip() {
    pause();
    // Drain remaining events into the log quickly
    const rounds = fight.round_log || [];
    while (state.roundIdx < rounds.length) {
      const round = rounds[state.roundIdx];
      if (state.eventIdx === 0) {
        appendLog("— Asalto " + round.round + " —", "evt-round");
      }
      const events = round.events || [];
      while (state.eventIdx < events.length) {
        const evt = events[state.eventIdx];
        if (evt.type === "knockdown" || evt.type === "stoppage") {
          appendLog(evt.text, evt.type === "knockdown" ? "evt-knockdown" : "evt-stoppage");
        }
        state.eventIdx += 1;
      }
      state.roundIdx += 1;
      state.eventIdx = 0;
    }
    showFinal();
  }

  // Init bars from first snapshot or max
  setBar(els.hpA, els.hpAText, maxHpA, maxHpA, "HP");
  setBar(els.hpB, els.hpBText, maxHpB, maxHpB, "HP");
  setBar(els.enA, null, maxEnA, maxEnA, "");
  setBar(els.enB, null, maxEnB, maxEnB, "");
  updateLiveStats();

  els.btnPlay.addEventListener("click", play);
  els.btnPause.addEventListener("click", pause);
  els.btnSkip.addEventListener("click", skip);

  // Auto-start playback
  play();
})();
