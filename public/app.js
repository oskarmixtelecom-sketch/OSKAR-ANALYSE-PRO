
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

// Navigation entre les trois onglets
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
    statusEl.textContent = data.message || "Serveur connecté";
  } catch (error) {
    statusEl.textContent = "Serveur non connecté";
  }
}

// Chargement des rencontres
document.getElementById("loadFixtures")
  .addEventListener("click", async () => {
    fixtureList.textContent = "Chargement des rencontres...";

    try {
      const date = document.getElementById("matchDate").value;
      const data = await api(
        "/api/fixtures?date=" + encodeURIComponent(date)
      );

      const matches = Array.isArray(data)
        ? data
        : data.fixtures || data.response || [];

      fixtureList.replaceChildren();

      if (!matches.length) {
        fixtureList.textContent = "Aucun match disponible pour cette date.";
        return;
      }

      matches.forEach(match => {
        const home = match.teams?.home?.name || match.home || "Domicile";
        const away = match.teams?.away?.name || match.away || "Extérieur";
        const item = document.createElement("div");

        item.className = "match-card";
        item.textContent = home + " - " + away;

        fixtureList.appendChild(item);
      });
    } catch (error) {
      fixtureList.textContent = "Erreur : " + error.message;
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
      analysisResult.textContent = "Erreur : " + error.message;
    }
  });

// Date du jour
const dateInput = document.getElementById("matchDate");

if (dateInput && !dateInput.value) {
  dateInput.value = new Date().toISOString().slice(0, 10);
}

checkStatus();
                      
