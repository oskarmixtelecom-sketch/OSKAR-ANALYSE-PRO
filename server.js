require("dotenv").config();

const http = require("http");
const fs = require("fs");
const path = require("path");
const http = require("http");
const fs = require("fs");
const path = require("path");

const PORT = process.env.PORT || 3000;
const API_KEY = process.env.API_FOOTBALL_KEY;
const API_URL = "https://v3.football.api-sports.io";

async function football(endpoint) {
  if (!API_KEY) {
    throw new Error("Clé API Football manquante");
  }

  const response = await fetch(API_URL + endpoint, {
    headers: { "x-apisports-key": API_KEY }
  });

  if (!response.ok) {
    throw new Error("Erreur API Football : " + response.status);
  }

  const data = await response.json();
  if (data.errors && Object.keys(data.errors).length) {
    throw new Error(JSON.stringify(data.errors));
  }

  return data.response || [];
}

function send(res, status, data) {
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Access-Control-Allow-Origin": "*"
  });
  res.end(JSON.stringify(data));
}

function serveFile(req, res) {
  let pathname = decodeURIComponent(
    new URL(req.url, "http://localhost").pathname
  );

  if (pathname === "/") pathname = "/index.html";

  const filePath = path.join(__dirname, "public", pathname);

  if (!filePath.startsWith(path.join(__dirname, "public"))) {
    res.writeHead(403);
    return res.end("Accès interdit");
  }

  fs.readFile(filePath, (error, content) => {
    if (error) {
      res.writeHead(404);
      return res.end("Fichier introuvable");
    }

    const ext = path.extname(filePath);
    const types = {
      ".html": "text/html",
      ".css": "text/css",
      ".js": "application/javascript"
    };

    res.writeHead(200, {
      "Content-Type": types[ext] || "application/octet-stream"
    });
    res.end(content);
  });
}

async function analyse(homeId, awayId) {
  const home = await football(`/fixtures?team=${homeId}&last=10`);
  const away = await football(`/fixtures?team=${awayId}&last=10`);

  function stats(matches, teamId) {
    let points = 0;
    let scored = 0;
    let conceded = 0;

    for (const match of matches) {
      const isHome = match.teams.home.id == teamId;
      const goalsFor = isHome
        ? match.goals.home : match.goals.away;
      const goalsAgainst = isHome
        ? match.goals.away : match.goals.home;

      if (goalsFor == null || goalsAgainst == null) continue;

      scored += goalsFor;
      conceded += goalsAgainst;

      if (goalsFor > goalsAgainst) points += 3;
      else if (goalsFor === goalsAgainst) points += 1;
    }

    const n = matches.length || 1;

    return {
      matchs: matches.length,
      points,
      butsMarques: Number((scored / n).toFixed(2)),
      butsEncaisses: Number((conceded / n).toFixed(2))
    };
  }

  const h = stats(home, homeId);
  const a = stats(away, awayId);

  const homeScore = 1.15 + h.points / 30 +
    h.butsMarques * 0.15 - h.butsEncaisses * 0.08;

  const awayScore = 1 + a.points / 30 +
    a.butsMarques * 0.15 - a.butsEncaisses * 0.08;

  const total = homeScore + awayScore;

  return {
    domicile: h,
    exterieur: a,
    probabilites: {
      victoireDomicile: Math.round(homeScore / (total + 0.5) * 100),
      matchNul: Math.round(0.5 / (total + 0.5) * 100),
      victoireExterieur: Math.round(awayScore / (total + 0.5) * 100)
    },
    avertissement: "Estimation statistique expérimentale, pas une garantie."
  };
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, "http://localhost");

  if (req.method === "OPTIONS") {
    res.writeHead(204, {
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "GET, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type"
    });
    return res.end();
  }

  try {
    if (url.pathname === "/api/status") {
      return send(res, 200, {
        online: true,
        apiConfigured: Boolean(API_KEY),
        application: "OSKAR ANALYSE PRO"
      });
    }

    if (url.pathname === "/api/leagues") {
      const season = url.searchParams.get("season") || "2026";
      const data = await football(`/leagues?season=${season}`);
      return send(res, 200, data);
    }

    if (url.pathname === "/api/fixtures") {
      const date = url.searchParams.get("date") ||
        new Date().toISOString().slice(0, 10);
      const data = await football(`/fixtures?date=${date}`);
      return send(res, 200, data);
    }

    if (url.pathname === "/api/team") {
      const id = url.searchParams.get("id");
      if (!id) return send(res, 400, { error: "ID équipe manquant" });

      const data = await football(`/fixtures?team=${id}&last=10`);
      return send(res, 200, data);
    }

    if (url.pathname === "/api/analyse") {
      const home = url.searchParams.get("home");
      const away = url.searchParams.get("away");

      if (!home || !away) {
        return send(res, 400, { error: "IDs des deux équipes requis" });
      }

      return send(res, 200, await analyse(home, away));
    }

    if (url.pathname.startsWith("/api/")) {
      return send(res, 404, { error: "Route API inconnue" });
    }

    return serveFile(req, res);

  } catch (error) {
    return send(res, 500, { error: error.message });
  }
});

server.listen(PORT, () => {
  console.log(`OSKAR ANALYSE PRO actif sur le port ${PORT}`);
});
