
const statusEl = document.getElementById("status");
const fixtureList = document.getElementById("fixtureList");
const analysisResult = document.getElementById("analysisResult");

async function api(url) {
  const response = await fetch(url);
  const data = await response.json();

  if (!response.ok) {
    throw new Error(data.error || "Erreur du serveur");
  }

  return data;
}

// Navigation entre les onglets
document.querySelectorAll("[data-tab]").forEach(button => {
  button.addEventListener("click", () => {
    const tab = button.dataset.tab;

    document.querySelectorAll("[data-tab]").forEach(b => {
      b.classList.toggle("active", b === button);
    });

    document.querySelectorAll(".panel").forEach(panel => {
      panel.classList.toggle("hidden", panel.id !== tab);
    });
  });
});

// Vérification du serveur
async function checkStatus() {
  try {
    const data = await api("/api/status");
    statusEl.textContent = data.online
      ? "Serveur connecté · TheSportsDB"
      : "Serveur non connecté";
  } catch (error) {
    statusEl.textContent = "Serveur non connecté";
  }
}

// Création d'un élément HTML
function createElement(tag, className, text) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text !== undefined) element.textContent = text;
  return element;
}

// Traduction des statuts
function getStatus(status) {
  const statuses = {
    NS: "À venir",
    FT: "Terminé",
    "1H": "1ère mi-temps",
    HT: "Mi-temps",
    "2H": "2e mi-temps",
    ET: "Prolongations",
    PEN: "Tirs au but",
    LIVE: "En direct",
    PST: "Reporté",
    CANC: "Annulé"
  };

  return statuses[status] || status || "Statut inconnu";
}

// Affichage des rencontres
function displayMatch(match) {
  const fixture = match.fixture || {};
  const teams = match.teams || {};
  const goals = match.goals || {};

  const home = teams.home || {};
  const away = teams.away || {};

  const card = createElement("div", "match-card");

  card.style.cssText = `
    background:#080d18;
    border:1px solid #444957;
    border-radius:12px;
    padding:15px;
    margin:12px 0;
  `;

  const league = createElement(
    "div",
    "match-league",
    match.league?.name || "Championnat"
  );

  league.style.cssText =
    "color:#e7bd62;font-size:13px;margin-bottom:12px;font-weight:bold;";

  card.appendChild(league);

  const teamsRow = createElement("div");
  teamsRow.style.cssText =
    "display:grid;grid-template-columns:1fr auto 1fr;align-items:center;gap:8px;";

  function makeTeam(team, align) {
    const box = createElement("div");
    box.style.cssText = `text-align:${align};min-width:0;`;

    if (team.logo) {
      const logo = createElement("img");
      logo.src = team.logo;
      logo.alt = team.name || "Club";
      logo.style.cssText =
        "width:38px;height:38px;object-fit:contain;display:block;margin:0 auto 7px;";
      logo.onerror = () => logo.style.display = "none";
      box.appendChild(logo);
    }

    const name = createElement(
      "div",
      "",
      team.name || "Équipe"
    );
    name.style.cssText =
      "font-size:14px;font-weight:bold;overflow-wrap:anywhere;";

    box.appendChild(name);
    return box;
  }

  const homeBox = makeTeam(home, "center");
  const awayBox = makeTeam(away, "center");

  const score = createElement("div");
  score.style.cssText =
    "font-size:22px;font-weight:bold;color:#e7bd62;text-align:center;white-space:nowrap;";

  const homeScore = goals.home;
  const awayScore = goals.away;

  if (homeScore !== null && homeScore !== undefined &&
      awayScore !== null && awayScore !== undefined) {
    score.textContent = `${homeScore} - ${awayScore}`;
  } else {
    score.textContent = "VS";
  }

  teamsRow.append(homeBox, score, awayBox);
  card.appendChild(teamsRow);

  const info = createElement("div");
  info.style.cssText =
    "display:flex;justify-content:space-between;gap:8px;flex-wrap:wrap;margin-top:14px;padding-top:10px;border-top:1px solid #343b49;font-size:12px;color:#b9bdc8;";

  const date = fixture.date
    ? new Date(fixture.date).toLocaleString("fr-FR", {
        day: "2-digit",
        month: "2-digit",
        hour: "2-digit",
        minute: "2-digit"
      })
    : "Horaire indisponible";

  const dateText = createElement("span", "", date);
  const statusText = createElement(
    "span",
    "",
    getStatus(fixture.status?.short)
  );

  statusText.style.color =
    fixture.status?.short === "NS" ? "#e7bd62" : "#8dd9a5";

  info.append(dateText, statusText);
  card.appendChild(info);

  if (fixture.venue?.name) {
    const venue = createElement(
      "div",
      "",
      "Stade : " + fixture.venue.name
    );
    venue.style.cssText =
      "font-size:11px;color:#888;margin-top:8px;";
    card.appendChild(venue);
  }

  return card;
}

// Chargement des rencontres
document.getElementById("loadFixtures")
  .addEventListener("click", async () => {
    fixtureList.textContent = "Chargement des rencontres...";

    try {
      const date = document.getElementById("matchDate").value;

      if (!date) {
        fixtureList.textContent = "Choisis une date.";
        return;
      }

      const data = await api(
        "/api/fixtures?date=" + encodeURIComponent(date)
      );

      const matches = Array.isArray(data)
        ? data
        : data.fixtures || data.response || [];

      fixtureList.replaceChildren();

      if (!matches.length) {
        fixtureList.textContent =
          "Aucun match disponible pour cette date.";
        return;
      }

      matches.forEach(match => {
        fixtureList.appendChild(displayMatch(match));
      });

      const count = createElement(
        "p",
        "",
        matches.length + " rencontre(s) trouvée(s)"
      );

      count.style.cssText =
        "color:#e7bd62;font-weight:bold;margin-top:15px;";

      fixtureList.appendChild(count);

    } catch (error) {
      fixtureList.textContent =
        "Erreur de chargement : " + error.message;
    }
  });

// Analyse statistique
document.getElementById("runAnalysis")
  .addEventListener("click", async () => {
    const home = document.getElementById("homeId").value.trim();
    const away = document.getElementById("awayId").value.trim();

    if (!home || !away || home === away) {
      analysisResult.textContent =
        "Entre deux identifiants de clubs différents.";
      return;
    }

    analysisResult.textContent = "Analyse en cours...";

    try {
      const data = await api(
        "/api/analyse?home=" + encodeURIComponent(home) +
        "&away=" + encodeURIComponent(away)
      );

      analysisResult.textContent = JSON.stringify(data, null, 2);

    } catch (error) {
      analysisResult.textContent =
        "Erreur : " + error.message;
    }
  });

// Date du jour
const dateInput = document.getElementById("matchDate");

if (dateInput && !dateInput.value) {
  const today = new Date();
  const localDate = new Date(
    today.getTime() - today.getTimezoneOffset() * 60000
  ).toISOString().slice(0, 10);

  dateInput.value = localDate;
}

// Supprimer l'ancien message API
fixtureList.textContent =
  "Choisis une date puis appuie sur Charger les matchs.";

checkStatus();
