/**
 * Playback for a completed match round_log (Django templates + vanilla JS).
 * Standing-room bars + ringside narrator summaries (~every 10 exchanges).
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
  const nameA = fight.boxer_a.name;
  const nameB = fight.boxer_b.name;
  const maxHpA = (fight.fight_stats && fight.fight_stats.a && fight.fight_stats.a.max_hp) || 100;
  const maxHpB = (fight.fight_stats && fight.fight_stats.b && fight.fight_stats.b.max_hp) || 100;
  const maxEnA = (fight.fight_stats && fight.fight_stats.a && fight.fight_stats.a.max_energy) || 100;
  const maxEnB = (fight.fight_stats && fight.fight_stats.b && fight.fight_stats.b.max_energy) || 100;

  const NARRATOR_WINDOW = 10;

  const PUNCH_ES = {
    jab: "jab",
    cross: "directo",
    hook: "gancho",
    uppercut: "uppercut",
    body_shot: "golpe al cuerpo",
    overhand: "overhand",
  };

  const els = {
    round: document.getElementById("round-indicator"),
    log: document.getElementById("event-log"),
    hpA: document.getElementById("hp-a"),
    hpB: document.getElementById("hp-b"),
    enA: document.getElementById("energy-a"),
    enB: document.getElementById("energy-b"),
    hpAText: document.getElementById("hp-a-text"),
    hpBText: document.getElementById("hp-b-text"),
    standingA: document.getElementById("standing-a"),
    standingB: document.getElementById("standing-b"),
    standingAText: document.getElementById("standing-a-text"),
    standingBText: document.getElementById("standing-b-text"),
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
    narratorBuf: [],
  };

  function fighterName(id) {
    if (id === idA) return nameA;
    if (id === idB) return nameB;
    return "el boxeador";
  }

  function punchLabel(evt) {
    if (evt.punch_nombre) return String(evt.punch_nombre).toLowerCase();
    const key = evt.punch;
    return PUNCH_ES[key] || key || "golpe";
  }

  function setBar(el, textEl, value, max, label) {
    const pct = Math.max(0, Math.min(100, (value / max) * 100));
    el.style.width = pct.toFixed(1) + "%";
    if (textEl) textEl.textContent = label + " " + Math.round(value);
  }

  function setStandingBar(el, textEl, snap) {
    if (!el) return;
    let ratio = 1;
    if (snap && typeof snap.ratio === "number") {
      ratio = snap.ratio;
    } else if (snap && typeof snap.remaining === "number" && snap.threshold) {
      ratio = snap.remaining / snap.threshold;
    }
    const pct = Math.max(0, Math.min(100, ratio * 100));
    el.style.width = pct.toFixed(1) + "%";
    el.classList.toggle("is-low", pct > 0 && pct <= 40);
    el.classList.toggle("is-critical", pct <= 15);
    if (textEl) {
      textEl.textContent = Math.round(pct) + "%";
    }
  }

  function applyStandingFromEvent(evt) {
    if (evt.standing_a) setStandingBar(els.standingA, els.standingAText, evt.standing_a);
    if (evt.standing_b) setStandingBar(els.standingB, els.standingBText, evt.standing_b);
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
    } else if (kind === "getup") {
      other.classList.remove("down");
    }
  }

  function appendLog(text, cls) {
    const li = document.createElement("li");
    if (cls) li.className = cls;
    li.textContent = text;
    els.log.appendChild(li);
    els.log.scrollTop = els.log.scrollHeight;
  }

  function countPhrase(n, singular, plural) {
    if (n <= 0) return "";
    if (n === 1) return "un " + singular;
    if (n === 2) return "dos " + plural;
    if (n === 3) return "tres " + plural;
    return n + " " + plural;
  }

  function joinEs(parts) {
    if (!parts.length) return "";
    if (parts.length === 1) return parts[0];
    if (parts.length === 2) return parts[0] + " y " + parts[1];
    return parts.slice(0, -1).join(", ") + " y " + parts[parts.length - 1];
  }

  function summarizeNarratorBuffer(buf) {
    if (!buf.length) return null;
    const byAtk = {};
    buf.forEach(function (evt) {
      const atk = evt.attacker_id;
      if (atk == null) return;
      if (!byAtk[atk]) {
        byAtk[atk] = { landed: {}, missed: 0, landedTotal: 0 };
      }
      const bucket = byAtk[atk];
      const label = punchLabel(evt);
      if (evt.type === "hit") {
        bucket.landed[label] = (bucket.landed[label] || 0) + 1;
        bucket.landedTotal += 1;
      } else if (evt.type === "miss") {
        bucket.missed += 1;
      }
    });

    const sentences = [];
    Object.keys(byAtk).forEach(function (atkId) {
      const bucket = byAtk[atkId];
      const name = fighterName(Number(atkId) === Number(atkId) ? Number(atkId) : atkId);
      const landedBits = [];
      Object.keys(bucket.landed).forEach(function (label) {
        const n = bucket.landed[label];
        landedBits.push(countPhrase(n, label, label + "s"));
      });
      const parts = [];
      if (bucket.landedTotal > 0) {
        parts.push("conecta " + (joinEs(landedBits) || countPhrase(bucket.landedTotal, "golpe", "golpes")));
      }
      if (bucket.missed > 0) {
        const missBit = countPhrase(bucket.missed, "golpe", "golpes");
        if (bucket.landedTotal > 0) {
          parts.push("pero falla " + missBit);
        } else {
          parts.push("falla " + missBit);
        }
      }
      if (!parts.length) return;
      let body = parts[0];
      for (let i = 1; i < parts.length; i++) {
        const p = parts[i];
        body += p.indexOf("pero ") === 0 ? ", " + p : " y " + p;
      }
      sentences.push(name + " " + body);
    });

    if (!sentences.length) return null;
    if (sentences.length === 1) return sentences[0] + ".";
    return sentences[0] + "; " + sentences[1] + ".";
  }

  function flushNarrator() {
    const text = summarizeNarratorBuffer(state.narratorBuf);
    state.narratorBuf = [];
    if (text) appendLog(text, "evt-narrator");
  }

  function updateLiveStats() {
    els.thrownA.textContent = String(state.thrown[idA]);
    els.thrownB.textContent = String(state.thrown[idB]);
    els.landedA.textContent = String(state.landed[idA]);
    els.landedB.textContent = String(state.landed[idB]);
    els.kdA.textContent = String(state.kd[idA]);
    els.kdB.textContent = String(state.kd[idB]);
  }

  function applyEvent(evt, opts) {
    const silentLog = opts && opts.silentLog;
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
    } else if (evt.type === "getup") {
      pulseFighter(evt.fighter_id, "getup");
      if (typeof evt.hp_a === "number") {
        setBar(els.hpA, els.hpAText, evt.hp_a, maxHpA, "HP");
        setBar(els.hpB, els.hpBText, evt.hp_b, maxHpB, "HP");
        setBar(els.enA, null, evt.energy_a, maxEnA, "");
        setBar(els.enB, null, evt.energy_b, maxEnB, "");
      }
    }

    applyStandingFromEvent(evt);

    if (evt.type === "knockdown") {
      state.kd[evt.attacker_id] = (state.kd[evt.attacker_id] || 0) + 1;
      if (!silentLog) {
        flushNarrator();
        appendLog(evt.text, "evt-knockdown");
      }
    } else if (evt.type === "getup") {
      if (!silentLog) {
        flushNarrator();
        appendLog(evt.text, "evt-getup");
      }
    } else if (evt.type === "stoppage") {
      if (!silentLog) {
        flushNarrator();
        appendLog(evt.text, "evt-stoppage");
      }
    } else if (evt.type === "fatigue") {
      if (!silentLog) {
        state.narratorBuf.push(evt);
        if (state.narratorBuf.length >= NARRATOR_WINDOW) flushNarrator();
      }
    } else if (evt.type === "hit" || evt.type === "miss") {
      if (!silentLog) {
        state.narratorBuf.push(evt);
        if (state.narratorBuf.length >= NARRATOR_WINDOW) flushNarrator();
      }
    } else if (!silentLog) {
      appendLog(evt.text || evt.type, "");
    }
    updateLiveStats();
  }

  function applySnapshot(snap) {
    if (!snap) return;
    setBar(els.hpA, els.hpAText, snap.a.hp, snap.a.max_hp || maxHpA, "HP");
    setBar(els.hpB, els.hpBText, snap.b.hp, snap.b.max_hp || maxHpB, "HP");
    setBar(els.enA, null, snap.a.energy, snap.a.max_energy || maxEnA, "");
    setBar(els.enB, null, snap.b.energy, snap.b.max_energy || maxEnB, "");
    if (snap.a.standing) setStandingBar(els.standingA, els.standingAText, snap.a.standing);
    if (snap.b.standing) setStandingBar(els.standingB, els.standingBText, snap.b.standing);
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
    flushNarrator();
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
      flushNarrator();
      appendLog("— Asalto " + round.round + " —", "evt-round");
      // Refill standing bar at round start from residual floor in snapshot if present
      if (round.snapshot) {
        if (round.snapshot.a && round.snapshot.a.standing) {
          // Prefer start-of-round: residual floor only — use fight_stats thresholds
        }
      }
    }

    if (state.eventIdx < events.length) {
      applyEvent(events[state.eventIdx]);
      state.eventIdx += 1;
    } else {
      flushNarrator();
      applySnapshot(round.snapshot);
      state.roundIdx += 1;
      state.eventIdx = 0;
    }

    if (state.playing) {
      const delay = state.eventIdx === 0 ? 500 : 320;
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
    const rounds = fight.round_log || [];
    while (state.roundIdx < rounds.length) {
      const round = rounds[state.roundIdx];
      if (state.eventIdx === 0) {
        flushNarrator();
        appendLog("— Asalto " + round.round + " —", "evt-round");
      }
      const events = round.events || [];
      while (state.eventIdx < events.length) {
        const evt = events[state.eventIdx];
        applyEvent(evt, { silentLog: true });
        if (evt.type === "knockdown" || evt.type === "stoppage" || evt.type === "getup") {
          appendLog(
            evt.text,
            evt.type === "knockdown"
              ? "evt-knockdown"
              : evt.type === "getup"
                ? "evt-getup"
                : "evt-stoppage"
          );
        } else if (evt.type === "hit" || evt.type === "miss" || evt.type === "fatigue") {
          state.narratorBuf.push(evt);
          if (state.narratorBuf.length >= NARRATOR_WINDOW) flushNarrator();
        }
        state.eventIdx += 1;
      }
      flushNarrator();
      state.roundIdx += 1;
      state.eventIdx = 0;
    }
    showFinal();
  }

  // Init bars
  setBar(els.hpA, els.hpAText, maxHpA, maxHpA, "HP");
  setBar(els.hpB, els.hpBText, maxHpB, maxHpB, "HP");
  setBar(els.enA, null, maxEnA, maxEnA, "");
  setBar(els.enB, null, maxEnB, maxEnB, "");

  const standInitA =
    (fight.fight_stats && fight.fight_stats.a && fight.fight_stats.a.standing) ||
    (fight.fight_stats && fight.fight_stats.standing && fight.fight_stats.standing.a);
  const standInitB =
    (fight.fight_stats && fight.fight_stats.b && fight.fight_stats.b.standing) ||
    (fight.fight_stats && fight.fight_stats.standing && fight.fight_stats.standing.b);
  // At fight start residual is 0 → full bar; use threshold-only if present
  function initStanding(sideSnap, el, textEl) {
    if (sideSnap && typeof sideSnap.threshold === "number") {
      const residual = sideSnap.residual || 0;
      const remaining = Math.max(0, sideSnap.threshold - residual);
      setStandingBar(el, textEl, {
        threshold: sideSnap.threshold,
        remaining: remaining,
        ratio: sideSnap.threshold ? remaining / sideSnap.threshold : 1,
      });
    } else {
      setStandingBar(el, textEl, { ratio: 1 });
    }
  }
  // Prefer first-round start: full unless residual carried (new fights start full)
  initStanding(
    standInitA && standInitA.threshold
      ? { threshold: standInitA.threshold, residual: 0 }
      : { threshold: 100, residual: 0 },
    els.standingA,
    els.standingAText
  );
  initStanding(
    standInitB && standInitB.threshold
      ? { threshold: standInitB.threshold, residual: 0 }
      : { threshold: 100, residual: 0 },
    els.standingB,
    els.standingBText
  );

  updateLiveStats();

  els.btnPlay.addEventListener("click", play);
  els.btnPause.addEventListener("click", pause);
  els.btnSkip.addEventListener("click", skip);

  play();
})();
