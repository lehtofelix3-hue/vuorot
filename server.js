const express = require('express');
const session = require('express-session');
const app = express();

app.use(express.urlencoded({ extended: true }));
app.use(express.json());
app.use(session({
  secret: process.env.SESSION_SECRET || 'vaihda-tama-satunnaiseksi-2026',
  resave: false,
  saveUninitialized: false
}));

const {
  CLIENT_ID,
  CLIENT_SECRET,
  REDIRECT_URI,
  BOT_TOKEN,
  GUILD_ID,
  ROLE_ID,
  CHANNEL_ID
} = process.env;

app.get('/', (req, res) => {
  const user = req.session.user;

  if (!user) {
    return res.send(`
      <!DOCTYPE html><html lang="fi"><head><meta charset="UTF-8"><title>Paneeli</title>
      <style>body{font-family:system-ui;background:#1e1f22;color:#fff;display:flex;justify-content:center;align-items:center;height:100vh;margin:0;}
      .box{background:#2b2d31;padding:32px;border-radius:12px;text-align:center;}
      a.btn{display:inline-block;margin-top:14px;padding:12px 20px;background:#5865F2;color:#fff;text-decoration:none;border-radius:8px;font-weight:bold;}</style></head>
      <body><div class="box"><h2>Host-paneeli</h2><p>Kirjaudu Discordilla jatkaaksesi.</p><a class="btn" href="/login">Kirjaudu Discordilla</a></div></body></html>
    `);
  }

  if (!user.hasRole) {
    return res.send(`
      <!DOCTYPE html><html lang="fi"><head><meta charset="UTF-8"><title>Ei oikeutta</title>
      <style>body{font-family:system-ui;background:#1e1f22;color:#fff;display:flex;justify-content:center;align-items:center;height:100vh;margin:0;}
      .box{background:#2b2d31;padding:32px;border-radius:12px;text-align:center;border:1px solid #da373c;}
      a{color:#949ba4;}</style></head>
      <body><div class="box"><h2 style="color:#f23f43;">Ei vaadittua roolia</h2><p>Hei <b>${user.username}</b>, sinulla ei ole oikeutta käyttää paneelia.</p><a href="/logout">Kirjaudu ulos</a></div></body></html>
    `);
  }

  res.send(`
    <!DOCTYPE html><html lang="fi"><head><meta charset="UTF-8"><title>Lähetä viesti</title>
    <style>body{font-family:system-ui;background:#1e1f22;color:#fff;display:flex;justify-content:center;align-items:center;height:100vh;margin:0;}
    .box{background:#2b2d31;padding:32px;border-radius:12px;width:400px;}
    input,textarea{width:100%;box-sizing:border-box;padding:10px;margin:8px 0 14px;border-radius:8px;border:1px solid #3f4147;background:#1e1f22;color:#fff;font-family:inherit;}
    button{width:100%;padding:12px;border:none;border-radius:8px;background:#23a559;color:#fff;font-weight:bold;cursor:pointer;}
    a{color:#949ba4;font-size:13px;}</style></head>
    <body><div class="box">
      <div style="display:flex;justify-content:space-between;align-items:center;"><span><b>${user.username}</b> ✅</span><a href="/logout">Kirjaudu ulos</a></div>
      <h2>Lähetä ilmoitus Discordiin</h2>
      <form action="/send" method="POST">
        <label>Otsikko / Vuoro</label>
        <input type="text" name="title" placeholder="esim. Peliaula auki" required>
        <label>Viesti</label>
        <textarea name="message" rows="3" placeholder="Kirjoita viesti Discord-kanavalle..." required></textarea>
        <button type="submit">Lähetä Discordiin</button>
      </form>
    </div></body></html>
  `);
});

app.get('/login', (req, res) => {
  const params = new URLSearchParams({
    client_id: CLIENT_ID,
    redirect_uri: REDIRECT_URI,
    response_type: 'code',
    scope: 'identify'
  });
  res.redirect(`https://discord.com/api/oauth2/authorize?${params.toString()}`);
});

app.get('/auth/discord/callback', async (req, res) => {
  const code = req.query.code;
  if (!code) return res.redirect('/');

  try {
    const tokenRes = await fetch('https://discord.com/api/oauth2/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        client_id: CLIENT_ID,
        client_secret: CLIENT_SECRET,
        grant_type: 'authorization_code',
        code,
        redirect_uri: REDIRECT_URI
      })
    });
    const tokenData = await tokenRes.json();

    const userRes = await fetch('https://discord.com/api/users/@me', {
      headers: { Authorization: `Bearer ${tokenData.access_token}` }
    });
    const userData = await userRes.json();

    const memberRes = await fetch(`https://discord.com/api/v10/guilds/${GUILD_ID}/members/${userData.id}`, {
      headers: { Authorization: `Bot ${BOT_TOKEN}` }
    });

    let hasRole = false;
    if (memberRes.ok) {
      const memberData = await memberRes.json();
      hasRole = Array.isArray(memberData.roles) && memberData.roles.includes(ROLE_ID);
    }

    req.session.user = {
      id: userData.id,
      username: userData.global_name || userData.username,
      hasRole
    };

    res.redirect('/');
  } catch (err) {
    console.error(err);
    res.status(500).send('Virhe kirjautumisessa.');
  }
});

app.post('/send', async (req, res) => {
  const user = req.session.user;
  if (!user || !user.hasRole) return res.status(403).send('Ei käyttöoikeutta.');

  const { title, message } = req.body;

  const dcRes = await fetch(`https://discord.com/api/v10/channels/${CHANNEL_ID}/messages`, {
    method: 'POST',
    headers: {
      Authorization: `Bot ${BOT_TOKEN}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      content: `📢 <@${user.id}> lähetti ilmoituksen:`,
      embeds: [{
        title,
        description: message,
        color: 0x5865F2,
        footer: { text: `code by GELiX, power by github` }
      }]
    })
  });

  if (!dcRes.ok) {
    return res.status(500).send('Viestin lähetys epäonnistui. Tarkista CHANNEL_ID ja botin kanavaoikeudet.');
  }

  res.send('<p style="font-family:system-ui;">Viesti lähetetty Discordiin! <a href="/">Takaisin</a></p>');
});

app.get('/logout', (req, res) => {
  req.session.destroy(() => res.redirect('/'));
});

app.listen(process.env.PORT || 3000, () => {
  console.log('Paneeli käynnissä');
});
