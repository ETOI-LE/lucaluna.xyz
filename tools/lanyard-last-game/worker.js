// Remembers the last game Discord showed you playing, so the site can show "Last game" after you stop.
// Lanyard only knows what you're doing right now. Once a minute this looks at your presence and, when
// the game changes or stops, saves it to your Lanyard KV (last_game, last_game_icon, last_game_end).
// It only writes when something changed. Runs as a Cloudflare Worker on a cron trigger, see README.

const iconOf = (a) => {
  const pic = (a.assets && a.assets.large_image) || '';
  if (pic.startsWith('mp:')) return `https://media.discordapp.net/${pic.slice(3)}`;
  return /^\d+$/.test(pic) && /^\d+$/.test(a.application_id || '') ? `https://cdn.discordapp.com/app-assets/${a.application_id}/${pic}.png` : '';
};

export default {
  async scheduled(controller, env, ctx) {
    const id = env.DISCORD_ID;
    if (!/^\d{15,21}$/.test(id || '') || !env.LANYARD_KEY) return;

    const res = await fetch(`https://api.lanyard.rest/v1/users/${id}`);
    if (!res.ok) return;
    const { data } = await res.json();
    if (!data) return;

    const kv = data.kv || {};
    const game = (data.activities || []).find((a) => a.type === 0 && a.name);
    let change = null;
    if (game) {
      // Playing: record the game, with last_game_end "0" meaning "still playing".
      const icon = iconOf(game);
      if (kv.last_game !== game.name || kv.last_game_icon !== icon || kv.last_game_end !== '0') {
        change = { last_game: game.name, last_game_icon: icon, last_game_end: '0' };
      }
    } else if (kv.last_game && kv.last_game_end === '0') {
      // Stopped since the last check: note when.
      change = { last_game_end: String(Date.now()) };
    }
    if (!change) return;

    await fetch(`https://api.lanyard.rest/v1/users/${id}/kv`, {
      method: 'PATCH',
      headers: { Authorization: env.LANYARD_KEY, 'Content-Type': 'application/json' },
      body: JSON.stringify(change),
    });
  },
};
