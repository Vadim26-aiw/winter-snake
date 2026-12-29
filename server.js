const express = require('express');
const http = require('http');
const { Server } = require('socket.io');

const app = express();
const server = http.createServer(app);
const io = new Server(server);

app.use(express.static('public'));

let tiktok = null;
let likes = 0;

async function startTikTok(user, sessionId) {
  if (tiktok) {
    try { await tiktok.disconnect(); } catch (e) {}
  }
  const clean = (user ? user : '').replace('@', '').trim();
  if (!clean) {
    io.emit('status', { connected: false, error: 'Введи нікнейм!' });
    return;
  }
  try {
    const mod = await import('tiktok-live-connector');
    const Client = mod.TikTokLiveConnection ? mod.TikTokLiveConnection : mod.WebcastPushConnection;
    const Ev = mod.WebcastEvent ? mod.WebcastEvent : { GIFT: 'gift', FOLLOW: 'follow', LIKE: 'like' };
    const opts = { processInitialData: false, enableExtendedGiftInfo: true };
    if (sessionId && sessionId.trim().length > 5) {
      opts.sessionId = sessionId.trim();
      opts.authenticateWs = true;
    }
    tiktok = new Client(clean, opts);
    await tiktok.connect();
    io.emit('status', { connected: true, username: clean });

    tiktok.on(Ev.GIFT, d => {
      if (d.giftType === 1 && !d.repeatEnd) return;
      const c = d.repeatCount ? d.repeatCount : 1;
      const rawName = (d.giftDetails && d.giftDetails.giftName) ? d.giftDetails.giftName : (d.giftName ? d.giftName : '');
      const n = rawName.toLowerCase();

      const isRose = n.includes('rose') ? true : (n.includes('троянд') ? true : d.giftId === 5655);
      const isDonut = n.includes('donut') ? true : (n.includes('doughnut') ? true : (n.includes('пончик') ? true : d.giftId === 5879));
      const isGalaxy = n.includes('galaxy') ? true : (n.includes('галактик') ? true : d.giftId === 5658);
      const isGG = n.includes('gg') ? true : d.giftId === 6064;

      if (isRose) {
        io.emit('addApples', { count: 5 * c });
      } else if (isDonut) {
        io.emit('addApples', { count: 50 * c });
      } else if (isGalaxy) {
        io.emit('addApples', { count: 150 * c });
      } else if (isGG) {
        io.emit('spawnTrap', { count: c });
      } else {
        const diamonds = (d.giftDetails && d.giftDetails.diamondCount) ? d.giftDetails.diamondCount : (d.diamondCount ? d.diamondCount : 1);
        io.emit('addApples', { count: Math.max(2, diamonds * c * 3) });
      }
    });

    tiktok.on(Ev.FOLLOW, () => io.emit('addApples', { count: 10 }));

    tiktok.on(Ev.LIKE, d => {
      likes += (d.likeCount ? d.likeCount : 1);
      if (likes >= 100) {
        io.emit('addApples', { count: Math.floor(likes / 100) * 2 });
        likes %= 100;
      }
    });

    tiktok.on('disconnected', () => io.emit('status', { connected: false, error: 'Ефір завершено' }));
  } catch (e) {
    io.emit('status', { connected: false, error: 'Не вдалося підключитися. Перевір ефір або Session ID.' });
  }
}

io.on('connection', s => {
  s.on('joinStream', p => startTikTok(p && p.username, p && p.sessionId));
});

const port = process.env.PORT ? process.env.PORT : 3000;
server.listen(port, () => console.log('Started on ' + port));
