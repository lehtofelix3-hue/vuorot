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

// Tallennetaan tulevat koulutukset muistiin
const upcomingTrainings = [];

function escapeHtml(str = '') {
  return String(str)
    .replace(/&/g, '&')
    .replace(/</g, '<')
    .replace(/>/g, '>')
    .replace(/"/g, '"');
}

function renderUpcomingTrainingsHtml() {
  if (upcomingTrainings.length === 0) {
    return `<div class="empty">Ei tulevia koulutuksia tällä hetkellä.</div>`;
  }

  return upcomingTrainings
    .map((t) => `
      <div class="training-card">
        <div class="training-badge">🎓 ${escapeHtml(t.trainingType)}</div>
        <div class="training-meta"><b>Kouluttaja:</b> ${escapeHtml(t.trainer)}</div>
        <div class="training-meta"><b>Apukouluttaja:</b> ${escapeHtml(t.assistant)}</div>
        <div class="training-meta"><b>Ajankohta:</b> ${escapeHtml(t.schedule)}</div>
        <div class="training-goal"><b>Tavoite:</b> ${escapeHtml(t.goal)}</div>
      </div>
    `)
    .join('');
}

app.get('/', (req, res) => {
  const user = req.session.user;

  if (!user) {
    return res.send(`
      <!DOCTYPE html><html lang="fi"><head><meta charset="UTF-8"><title>Ylläpitopaneeli</title>
      <style>
        body{font-family:system-ui;background:#1e1f22;color:#fff;display:flex;justify-content:center;align-items:center;min-height:100vh;margin:0;padding:20px;box-sizing:border-box;}
        .box{background:#2b2d31;padding:32px;border-radius:14px;text-align:center;max-width:420px;width:100%;box-shadow:0 10px 30px rgba(0,0,0,.35);}
        a.btn{display:inline-block;margin-top:16px;padding:12px 22px;background:#5865F2;color:#fff;text-decoration:none;border-radius:8px;font-weight:bold;}
        p{color:#b5bac1;line-height:1.5;}
      </style></head>
      <body><div class="box">
        <h2>🛡️ Ylläpidon Vuoro- & Koulutuspaneeli</h2>
        <p>Kirjaudu Discordilla nähdäksesi tulevat koulutukset ja hallinnoidaksesi vuoroja sekä koulutuksia.</p>
        <a class="btn" href="/login">Kirjaudu Discordilla</a>
      </div></body></html>
    `);
  }

  // Kirjautunut käyttäjä ilman vaadittua roolia: voi katsoa tulevat koulutukset, mutta ei voi luoda tai pitää niitä
  if (!user.hasRole) {
    return res.send(`
      <!DOCTYPE html><html lang="fi"><head><meta charset="UTF-8"><title>Tulevat koulutukset</title>
      <style>
        body{font-family:system-ui;background:#1e1f22;color:#fff;display:flex;justify-content:center;align-items:flex-start;min-height:100vh;margin:0;padding:28px 16px;box-sizing:border-box;}
        .box{background:#2b2d31;padding:28px;border-radius:14px;width:540px;max-width:100%;box-shadow:0 10px 30px rgba(0,0,0,.35);}
        .top{display:flex;justify-content:space-between;align-items:center;gap:12px;margin-bottom:16px;}
        .notice{background:#382529;border:1px solid #da373c;color:#ffd2d4;padding:12px 14px;border-radius:10px;font-size:14px;line-height:1.45;margin-bottom:20px;}
        .training-card{background:#1e1f22;border:1px solid #3f4147;border-radius:10px;padding:14px;margin-bottom:12px;}
        .training-badge{display:inline-block;background:#5865F2;color:#fff;font-weight:bold;font-size:13px;padding:4px 10px;border-radius:999px;margin-bottom:8px;}
        .training-meta{font-size:14px;color:#dbdee1;margin:4px 0;}
        .training-goal{font-size:14px;color:#b5bac1;margin-top:8px;padding-top:8px;border-top:1px solid #2f3136;}
        .empty{background:#1e1f22;border:1px dashed #3f4147;border-radius:10px;padding:18px;text-align:center;color:#949ba4;}
        a{color:#949ba4;font-size:13px;}
      </style></head>
      <body><div class="box">
        <div class="top">
          <span><b>${escapeHtml(user.username)}</b></span>
          <a href="/logout">Kirjaudu ulos</a>
        </div>
        <div class="notice">
          🔒 Sinulla ei ole vaadittua roolia koulutusten tai vuorojen luomiseen ja pitämiseen. Voit kuitenkin tarkastella alta tulevia koulutuksia.
        </div>
        <h2>📅 Tulevat koulutukset</h2>
        ${renderUpcomingTrainingsHtml()}
      </div></body></html>
    `);
  }

  // Täysi näkymä valtuutetulle käyttäjälle (lukitut pohjat, ei vapaata viestikenttää)
  res.send(`
    <!DOCTYPE html><html lang="fi"><head><meta charset="UTF-8"><title>Ylläpitopaneeli</title>
    <style>
      body{font-family:system-ui;background:#1e1f22;color:#fff;display:flex;justify-content:center;align-items:flex-start;min-height:100vh;margin:0;padding:24px 16px;box-sizing:border-box;}
      .box{background:#2b2d31;padding:28px;border-radius:14px;width:560px;max-width:100%;box-shadow:0 10px 30px rgba(0,0,0,.35);}
      .top{display:flex;justify-content:space-between;align-items:center;}
      .tabs{display:flex;gap:8px;margin:18px 0;}
      .tab{flex:1;padding:10px;border:none;border-radius:8px;background:#1e1f22;color:#b5bac1;font-weight:bold;cursor:pointer;}
      .tab.active{background:#5865F2;color:#fff;}
      label{display:block;font-size:13px;font-weight:600;color:#dbdee1;margin-top:10px;}
      input,select,textarea{width:100%;box-sizing:border-box;padding:10px;margin:6px 0 10px;border-radius:8px;border:1px solid #3f4147;background:#1e1f22;color:#fff;font-family:inherit;}
      .locked-box{background:#18191c;border:1px solid #383a40;border-radius:8px;padding:10px 12px;margin:6px 0 12px;font-size:13px;color:#b5bac1;}
      button.submit{width:100%;padding:12px;border:none;border-radius:8px;background:#23a559;color:#fff;font-weight:bold;cursor:pointer;margin-top:8px;}
      button.submit.training{background:#5865F2;}
      .upcoming-section{margin-top:26px;padding-top:20px;border-top:1px solid #3f4147;}
      .training-card{background:#1e1f22;border:1px solid #3f4147;border-radius:10px;padding:12px 14px;margin-bottom:10px;}
      .training-badge{display:inline-block;background:#5865F2;color:#fff;font-weight:bold;font-size:12px;padding:4px 10px;border-radius:999px;margin-bottom:6px;}
      .training-meta{font-size:13px;color:#dbdee1;margin:3px 0;}
      .training-goal{font-size:13px;color:#b5bac1;margin-top:6px;}
      .empty{background:#1e1f22;border:1px dashed #3f4147;border-radius:10px;padding:14px;text-align:center;color:#949ba4;font-size:13px;}
      a{color:#949ba4;font-size:13px;}
      .hidden{display:none;}
    </style></head>
    <body><div class="box">
      <div class="top">
        <span><b>${escapeHtml(user.username)}</b> ✅</span>
        <a href="/logout">Kirjaudu ulos</a>
      </div>

      <div class="tabs">
        <button type="button" class="tab active" id="tab-shift" onclick="showTab('shift')">🛡️ Vuoro</button>
        <button type="button" class="tab" id="tab-training" onclick="showTab('training')">🎓 Koulutus</button>
      </div>

      <div id="section-shift">
        <h2>🛡️ Uusi ylläpitovuoro</h2>
        <div class="locked-box">🔒 <b>Lukittu:</b> Ylihostaaja <b>@GELiX</b> sekä virallinen vuoropohja luodaan automaattisesti. Täytä vain alla olevat kohdat.</div>
        <form action="/send" method="POST">
          <label>Hostaaja (tägi / nimi)</label>
          <input type="text" name="host" placeholder="esim. @Kayttaja" required>

          <label>Apuhostaaja (tägi / nimi)</label>
          <input type="text" name="cohost" placeholder="esim. @Apulainen tai Ei apuhostaajaa" required>

          <label>Vuoron tavoite ja pääasiat</label>
          <textarea name="goal" rows="3" placeholder="Kirjoita mitä vuoron aikana tehdään ja mihin keskitytään..." required></textarea>

          <button type="submit" class="submit">Lähetä vuoroilmoitus Discordiin</button>
        </form>
      </div>

      <div id="section-training" class="hidden">
        <h2>🎓 Uusi ylläpitokoulutus</h2>
        <div class="locked-box">🔒 <b>Lukittu:</b> Ylijohtaja <b>@GELiX</b> sekä virallinen koulutuspohja luodaan automaattisesti. Täytä vain alla olevat kohdat.</div>
        <form action="/send-training" method="POST">
          <label>Koulutus (valitse tyyppi)</label>
          <select name="trainingType" required>
            <option value="Moderaattorikoulutus">Moderaattorikoulutus</option>
            <option value="Valvojakoulutus">Valvojakoulutus</option>
            <option value="Rakentajakoulutus">Rakentajakoulutus</option>
            <option value="Kehittäjäkoulutus">Kehittäjäkoulutus</option>
          </select>

          <label>Kouluttaja (tägi / nimi)</label>
          <input type="text" name="trainer" placeholder="esim. @Kouluttaja" required>

          <label>Apukouluttaja (tägi / nimi)</label>
          <input type="text" name="assistant" placeholder="esim. @Apukouluttaja tai Ei apukouluttajaa" required>

          <label>Ajankohta</label>
          <input type="text" name="schedule" placeholder="esim. Huomenna klo 18:30" required>

          <label>Koulutuksen tavoite ja ohjelma</label>
          <textarea name="goal" rows="3" placeholder="Kirjoita koulutuksen tavoitteet ja keskeiset aiheet..." required></textarea>

          <button type="submit" class="submit training">Julkaise koulutus & lähetä Discordiin</button>
        </form>
      </div>

      <div class="upcoming-section">
        <h3>📅 Tulevat koulutukset</h3>
        ${renderUpcomingTrainingsHtml()}
      </div>
    </div>

    <script>
      function showTab(name) {
        document.getElementById('section-shift').classList.toggle('hidden', name !== 'shift');
        document.getElementById('section-training').classList.toggle('hidden', name !== 'training');
        document.getElementById('tab-shift').classList.toggle('active', name === 'shift');
        document.getElementById('tab-training').classList.toggle('active', name === 'training');
      }
    </script>
    </body></html>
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

  const host = (req.body.host || '').trim();
  const cohost = (req.body.cohost || '').trim();
  const goal = (req.body.goal || '').trim();

  const shiftMessage = [
    '@ylläpito',
    '',
    '🛡️ **YLLÄPIDON VUORO & VASTUUJAKO**',
    '══════════════════════════════',
    '👑 **Ylihostaaja:** @GELiX',
    `🛡️ **Hostaaja:** ${host}`,
    `🤝 **Apuhostaaja:** ${cohost}`,
    '══════════════════════════════',
    '📌 **INFO & TOIMINTAOHJEET**',
    '• Hostaaja vastaa vuoron kulusta, päätöksistä ja ohjeistuksesta vuoron aikana.',
    '• Apuhostaaja tukee hostaajaa ja auttaa käytännön tilanteissa.',
    '• Ylihostaaja (@GELiX) ei liity vuoroon mukaan, ellei itse erikseen niin halua.',
    '• Pidämme huolen selkeästä ja asiallisesta toiminnasta koko vuoron ajan.',
    '',
    '🎯 **VUORON TAVOITE**',
    goal,
    '══════════════════════════════'
  ].join('\n');

  const dcRes = await fetch(`https://discord.com/api/v10/channels/${CHANNEL_ID}/messages`, {
    method: 'POST',
    headers: {
      Authorization: `Bot ${BOT_TOKEN}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      content: shiftMessage
    })
  });

  if (!dcRes.ok) {
    return res.status(500).send('Vuoroilmoituksen lähetys epäonnistui. Tarkista CHANNEL_ID ja botin kanavaoikeudet.');
  }

  res.send('<p style="font-family:system-ui;">Vuoroilmoitus lähetetty Discordiin! <a href="/">Takaisin</a></p>');
});

app.post('/send-training', async (req, res) => {
  const user = req.session.user;
  if (!user || !user.hasRole) return res.status(403).send('Ei käyttöoikeutta.');

  const allowedTypes = [
    'Moderaattorikoulutus',
    'Valvojakoulutus',
    'Rakentajakoulutus',
    'Kehittäjäkoulutus'
  ];

  const trainingType = allowedTypes.includes(req.body.trainingType)
    ? req.body.trainingType
    : 'Moderaattorikoulutus';
  const trainer = (req.body.trainer || '').trim();
  const assistant = (req.body.assistant || '').trim();
  const schedule = (req.body.schedule || '').trim();
  const goal = (req.body.goal || '').trim();

  upcomingTrainings.unshift({
    trainingType,
    trainer,
    assistant,
    schedule,
    goal
  });

  const trainingMessage = [
    '@ylläpito',
    '',
    `🎓 **YLLÄPIDON KOULUTUS: ${trainingType.toUpperCase()}**`,
    '══════════════════════════════',
    '👑 **Ylijohtaja:** @GELiX',
    `👨‍🏫 **Kouluttaja:** ${trainer}`,
    `🤝 **Apukouluttaja:** ${assistant}`,
    `🕒 **Ajankohta:** ${schedule}`,
    '══════════════════════════════',
    '📌 **INFO & KÄYTÄNNÖT**',
    '• Kouluttaja vastaa koulutuksen kulusta, sisällöstä ja ohjeistuksesta.',
    '• Apukouluttaja tukee koulutuksen järjestelyissä ja osallistujien ohjauksessa.',
    '• Ylijohtaja (@GELiX) ei liity koulutukseen mukaan, ellei itse erikseen niin halua.',
    '• Olethan paikalla ajoissa ja valmiina osallistumaan.',
    '',
    '🎯 **KOULUTUKSEN TAVOITE & SISÄLTÖ**',
    goal,
    '══════════════════════════════'
  ].join('\n');

  const dcRes = await fetch(`https://discord.com/api/v10/channels/${CHANNEL_ID}/messages`, {
    method: 'POST',
    headers: {
      Authorization: `Bot ${BOT_TOKEN}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      content: trainingMessage
    })
  });

  if (!dcRes.ok) {
    return res.status(500).send('Koulutusilmoituksen lähetys epäonnistui. Tarkista CHANNEL_ID ja botin kanavaoikeudet.');
  }

  res.send('<p style="font-family:system-ui;">Koulutus lisätty tuleviin ja ilmoitus lähetetty Discordiin! <a href="/">Takaisin</a></p>');
});

app.get('/logout', (req, res) => {
  req.session.destroy(() => res.redirect('/'));
});

app.listen(process.env.PORT || 3000, () => {
  console.log('Paneeli käynnissä');
});
