/**
 * HTML5 drag-and-drop for the weekly training planner.
 * Drops a session type onto a day column and POSTs to the drop endpoint.
 */
(function () {
  const grid = document.getElementById("week-grid");
  if (!grid) return;

  const dropUrl = grid.dataset.dropUrl;
  const csrf = grid.dataset.csrf;
  const feedback = document.getElementById("drop-feedback");

  function showFeedback(text, isError) {
    if (!feedback) return;
    feedback.hidden = false;
    feedback.textContent = text;
    feedback.style.color = isError ? "#b91c1c" : "#166534";
  }

  document.querySelectorAll(".palette-chip").forEach(function (chip) {
    chip.addEventListener("dragstart", function (ev) {
      ev.dataTransfer.setData("text/plain", chip.dataset.sessionType);
      ev.dataTransfer.effectAllowed = "copy";
      chip.classList.add("dragging");
    });
    chip.addEventListener("dragend", function () {
      chip.classList.remove("dragging");
    });
  });

  document.querySelectorAll(".day-dropzone").forEach(function (zone) {
    zone.addEventListener("dragover", function (ev) {
      ev.preventDefault();
      ev.dataTransfer.dropEffect = "copy";
      zone.classList.add("drag-over");
    });
    zone.addEventListener("dragleave", function () {
      zone.classList.remove("drag-over");
    });
    zone.addEventListener("drop", function (ev) {
      ev.preventDefault();
      zone.classList.remove("drag-over");
      const sessionType = ev.dataTransfer.getData("text/plain");
      const day = zone.dataset.day;
      if (!sessionType || !day) return;

      const body = new URLSearchParams();
      body.set("session_type", sessionType);
      body.set("day", day);
      body.set("csrfmiddlewaretoken", csrf);

      fetch(dropUrl, {
        method: "POST",
        headers: {
          "X-Requested-With": "XMLHttpRequest",
          "X-CSRFToken": csrf,
          Accept: "application/json",
        },
        body: body,
        credentials: "same-origin",
      })
        .then(function (res) {
          return res.json().then(function (data) {
            return { ok: res.ok, status: res.status, data: data };
          });
        })
        .then(function (result) {
          if (!result.ok || !result.data.ok) {
            showFeedback(
              (result.data && result.data.error) || "No se pudo soltar la sesión.",
              true
            );
            return;
          }
          showFeedback(
            "Sesión " +
              sessionType +
              " " +
              result.data.start_time +
              "–" +
              result.data.end_time +
              " añadida. Recargando…",
            false
          );
          window.location.reload();
        })
        .catch(function () {
          showFeedback("Error de red al planificar.", true);
        });
    });
  });
})();
