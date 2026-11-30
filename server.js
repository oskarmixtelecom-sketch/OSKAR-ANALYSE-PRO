
const fs = require("fs");
const path = require("path");
const SPORTSTATS_API_KEY = process.env.SPORTSTATS_API_KEY;

async function getSportStatsMatches(date) {
  if (!SPORTSTATS_API_KEY) {
    throw new Error("Clé SPORTSTATS_API_KEY introuvable dans Vercel");
  }

  const url =
    "https://api.sportstatsapi.com/api/v1/soccer/matches?date=" +
    encodeURIComponent(date) +
    "&limit=100";

  const response = await fetch(url, {
    headers: {
      Authorization: "Bearer " + SPORTSTATS_API_KEY
    }
  });

  const data = await response.json();

  if (!response.ok || !data.success) {
    throw new Error(
      data.error?.message || "Erreur SportStatsAPI : " + response.status
    );
  }

  return (data.data || []).map(match => ({
    fixture: {
      id: match.id,
      date: match.start_at || match.start_date || "",
      status: {
        short: match.status || match.status_code || "NS",
        long: match.status || match.status_code || "À venir"
      },
      venue: {
        name: match.venue || ""
      }
    },
    league: {
      id: match.league_id,
      name: match.league_name || "Championnat",
      logo: ""
    },
    teams: {
      home: {
        id: match.home_team?.id,
        name: match.home_team?.display_name || match.home_team?.name || "Domicile",
        logo: ""
      },
      away: {
        id: match.away_team?.id,
        name: match.away_team?.display_name || match.away_team?.name || "Extérieur",
        logo: ""
      }
    },
    goals: {
      home: match.home_team?.score ?? null,
      away: match.away_team?.score ?? null
    },
    country: ""
  }));
}

const PUBLIC_DIR = path.resolve(__dirname, "public");

// Liste des championnats à consulter
const LEAGUES = [
  "4328", // Angleterre
  "4331", // Allemagne
  "4332", // Italie
  "4334", // France
  "4335", // Espagne
  "4337", // Pays-Bas
  "4338", // Belgique
  "4344", // Portugal
  "4351", // Brésil
  "4406"  // Argentine
];

// Connexion à TheSportsDB
async function sports(endpoint, params = {}) {
  const query = new URLSearchParams(params);

  const url =
    API_URL + "/" + endpoint +
    (query.toString() ? "?" + query.toString() : "");

  const response = await fetch(url);

  if (!response.ok) {
    throw new Error(
      "Erreur TheSportsDB : " + response.status
    );
  }

  return await response.json();
}

// Conversion des matchs
function mapEvent(event) {
  const homeScore = event.intHomeScore;
  const awayScore = event.intAwayScore;

  const finished =
    homeScore !== null &&
    homeScore !== undefined &&
    awayScore !== null &&
    awayScore !== undefined;

  return {
    fixture: {
      id: event.idEvent,
      date: event.strTimestamp || event.dateEvent || "",
      status: {
        short: event.strStatus || (finished ? "FT" : "NS"),
        long: event.strStatus || (finished ? "Terminé" : "À venir")
      },
      venue: {
        name: event.strVenue || ""
      }
    },

    league: {
      id: event.idLeague,
      name: event.strLeague || "Championnat inconnu",
      logo: event.strLeagueBadge || ""
    },

    teams: {
      home: {
        id: event.idHomeTeam,
        name: event.strHomeTeam || "Équipe domicile",
        logo: event.strHomeTeamBadge || ""
      },

      away: {
        id: event.idAwayTeam,
        name: event.strAwayTeam || "Équipe extérieure",
        logo: event.strAwayTeamBadge || ""
      }
    },

    goals: {
      home: finished ? Number(homeScore) : null,
      away: finished ? Number(awayScore) : null
    },

    country: event.strCountry || ""
  };
}

// Réponse JSON
function send(res, status, data) {
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Access-Control-Allow-Origin": "*",
    "Cache-Control": "no-store"
  });

  res.end(JSON.stringify(data));
}

// Affichage des fichiers du site
function serveFile(req, res) {
  let pathname;

  try {
    pathname = decodeURIComponent(
      new URL(req.url, "http://localhost").pathname
    );
  } catch {
    res.writeHead(400);
    return res.end("Adresse invalide");
  }

  if (pathname === "/") {
    pathname = "/index.html";
  }

  const filePath = path.resolve(
    PUBLIC_DIR,
    "." + pathname
  );

  if (
    filePath !== PUBLIC_DIR &&
    !filePath.startsWith(PUBLIC_DIR + path.sep)
  ) {
    res.writeHead(403);
    return res.end("Accès interdit");
  }

  fs.readFile(filePath, (error, content) => {
    if (error) {
      res.writeHead(404);
      return res.end("Fichier introuvable");
    }

    const types = {
      ".html": "text/html; charset=utf-8",
      ".css": "text/css; charset=utf-8",
      ".js": "application/javascript; charset=utf-8",
      ".json": "application/json; charset=utf-8",
      ".png": "image/png",
      ".jpg": "image/jpeg",
      ".jpeg": "image/jpeg",
      ".svg": "image/svg+xml",
      ".ico": "image/x-icon"
    };

    const ext = path.extname(filePath).toLowerCase();

    res.writeHead(200, {
      "Content-Type":
        types[ext] || "application/octet-stream"
    });

    res.end(content);
  });
}

// Historique d'une équipe
async function getTeamMatches(teamId) {
  const data = await sports("eventslast.php", {
    id: teamId
  });

  return (data.results || []).map(mapEvent);
}

// Calcul des statistiques
function calculateStats(matches, teamId) {
  let points = 0;
  let scored = 0;
  let conceded = 0;
  let count = 0;

  for (const match of matches) {
    if (
      match.goals.home === null ||
      match.goals.away === null
    ) {
      continue;
    }

    const isHome =
      String(match.teams.home.id) === String(teamId);

    const isAway =
      String(match.teams.away.id) === String(teamId);

    if (!isHome && !isAway) continue;

    const goalsFor = isHome
      ? match.goals.home
      : match.goals.away;

    const goalsAgainst = isHome
      ? match.goals.away
      : match.goals.home;

    scored += goalsFor;
    conceded += goalsAgainst;
    count++;

    if (goalsFor > goalsAgainst) {
      points += 3;
    } else if (goalsFor === goalsAgainst) {
      points += 1;
    }
  }

  const n = count || 1;

  return {
    matchs: count,
    points,
    butsMarques: Number((scored / n).toFixed(2)),
    butsEncaisses: Number((conceded / n).toFixed(2))
  };
}

// Analyse de deux équipes
async function analyse(homeId, awayId) {
  const [homeMatches, awayMatches] = await Promise.all([
    getTeamMatches(homeId),
    getTeamMatches(awayId)
  ]);

  const home = calculateStats(homeMatches, homeId);
  const away = calculateStats(awayMatches, awayId);

  if (!home.matchs || !away.matchs) {
    return {
      erreur:
        "Historique insuffisant pour analyser les deux équipes.",
      domicile: home,
      exterieur: away,
      avertissement:
        "Les données gratuites peuvent être incomplètes."
    };
  }

  const homeScore =
    1.15 +
    home.points / 30 +
    home.butsMarques * 0.15 -
    home.butsEncaisses * 0.08;

  const awayScore =
    1 +
    away.points / 30 +
    away.butsMarques * 0.15 -
    away.butsEncaisses * 0.08;

  const total = homeScore + awayScore;

  return {
    domicile: home,
    exterieur: away,

    probabilites: {
      victoireDomicile: Math.round(
        homeScore / (total + 0.5) * 100
      ),

      matchNul: Math.round(
        0.5 / (total + 0.5) * 100
      ),

      victoireExterieur: Math.round(
        awayScore / (total + 0.5) * 100
      )
    },

    avertissement:
      "Estimation expérimentale. Historique gratuit potentiellement incomplet. Aucune garantie de résultat."
  };
}

// Gestion des requêtes
module.exports = async (req, res) => {
  if (req.method === "OPTIONS") {
    res.writeHead(204, {
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "GET, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type"
    });

    return res.end();
  }

  if (req.method !== "GET") {
    return send(res, 405, {
      error: "Méthode non autorisée"
    });
  }

  let url;

  try {
    url = new URL(req.url, "http://localhost");
  } catch {
    return send(res, 400, {
      error: "Adresse invalide"
    });
  }

  try {

    // Vérification du serveur
    if (url.pathname === "/api/status") {
      return send(res, 200, {
        online: true,
        apiConfigured: true,
        provider: "TheSportsDB",
        application: "OSKAR ANALYSE PRO"
      });
    }

    // Récupération des matchs de plusieurs championnats
    if (url.pathname === "/api/fixtures") {
      const date =
        url.searchParams.get("date") ||
        new Date().toISOString().slice(0, 10);

      const results = await Promise.allSettled(
        LEAGUES.map(id =>
          sports("eventsday.php", {
            d: date,
            l: id
          })
        )
      );

      const events = results
        .filter(result => result.status === "fulfilled")
        .flatMap(result =>
          result.value.events || []
        );

      const uniqueEvents = [
        ...new Map(
          events.map(event => [
            event.idEvent,
            event
          ])
        ).values()
      ];

      uniqueEvents.sort((a, b) =>
        String(a.strTimestamp || a.dateEvent)
          .localeCompare(
            String(b.strTimestamp || b.dateEvent)
          )
      );

      return send(
        res,
        200,
        uniqueEvents.map(mapEvent)
      );
    }

    // Liste des championnats
    if (url.pathname === "/api/leagues") {
      const data = await sports(
        "search_all_leagues.php",
        { s: "Soccer" }
      );

      return send(
        res,
        200,
        (data.countries || []).map(league => ({
          league: {
            id: league.idLeague,
            name: league.strLeague,
            logo: league.strBadge || ""
          },

          country: {
            name: league.strCountry || ""
          }
        }))
      );
    }

    // Historique d'une équipe
    if (url.pathname === "/api/team") {
      const id = url.searchParams.get("id");

      if (!id) {
        return send(res, 400, {
          error: "ID équipe manquant"
        });
      }

      const data = await getTeamMatches(id);

      return send(res, 200, data);
    }

    // Analyse des deux équipes
    if (url.pathname === "/api/analyse") {
      const home = url.searchParams.get("home");
      const away = url.searchParams.get("away");

      if (!home || !away) {
        return send(res, 400, {
          error: "IDs des deux équipes requis"
        });
      }

      const result = await analyse(home, away);

      return send(res, 200, result);
    }

    // Route API inconnue
    if (url.pathname.startsWith("/api/")) {
      return send(res, 404, {
        error: "Route API inconnue"
      });
    }

    // Fichiers du site
    return serveFile(req, res);

  } catch (error) {
    console.error(
      "Erreur OSKAR ANALYSE PRO :",
      error
    );

    return send(res, 500, {
      error:
        error.message || "Erreur serveur"
    });
  }
};
