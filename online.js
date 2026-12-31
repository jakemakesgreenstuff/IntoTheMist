// The leaderboard for all players. It lives in a Supabase database, which leaderboard-setup.sql sets up.
// Both of these are meant to be public. All they allow is reading the scores, and posting one through its checks.
// Never put the secret key or the database password in here.
const ONLINE_URL = "https://rtqqqeakzdnnrbfbmwzr.supabase.co/rest/v1/";
const ONLINE_KEY = "sb_publishable_zjsmrsHPmqbu9-MCtcP5xw_mhDDkki6";
const ONLINE_WAIT = 10000;     // how long to wait for an answer, in thousandths of a second

// Ask the database for something. If it refuses for a reason the player should hear, the error has "forPlayer".
function askOnline(path, body) {
  return fetch(ONLINE_URL + path, {
    method: body ? "POST" : "GET",
    headers: { apikey: ONLINE_KEY, ...(body && { "Content-Type": "application/json" }) },
    body: body && JSON.stringify(body),
    cache: "no-store",
    signal: AbortSignal.timeout(ONLINE_WAIT),
  }).then(answer => answer.json().then(result => {
    if (answer.ok) return result;
    throw Object.assign(new Error(result.message), { forPlayer: result.code === "P0001" });
  }));
}

// game.js uses these if this file has loaded, and carries on without them if not.
window.online = {
  // The best few voyages by anyone, best first.
  best: count => askOnline(`scores?select=id,name,score,stops&season=eq.${SEASON}&order=score.desc,id&limit=${count}`),
  // Add a voyage. Gives back its id, and its place among all of them.
  post: (name, run) => askOnline("rpc/post_score", { p_name: name, p_score: run.score, p_stops: run.stops, p_crew: run.crew, p_ending: run.ending, p_season: SEASON }),
};
