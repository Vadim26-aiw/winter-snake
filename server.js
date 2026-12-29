const express = require('express');
const http = require('http');
const { Server } = require('socket.io');

const app = express();
const server = http.createServer(app);
const io = new Server(server);

app.use(express.static('public'));

let tiktokConnection = null;
let likeBuffer = 0;

async function connectToTikTok(username, sessionId) {
  if (tiktokConnection) {
    try { await tiktokConnection.disconnect(); } catch (e) {}
  }

  const cleanUser = (username || '').replace('@', '').trim();
  if (!cleanUser) {
    io.emit('status', { connected: false, error: 'Введи нікнейм TikTok!' });
    return;
  }

  try {
    const { TikTokLiveConnection, WebcastEvent } = await import('tiktok-live-connector');

    const options = {
      processInitialData: false,
      enableExtendedGiftInfo: true
    };

    if (sessionId && sessionId.trim().length > 5) {
      options.sessionId = sessionId.trim();
      options.authenticateWs = true;
    }

    tiktokConnection = new TikTokLiveConnection(cleanUser, options);

    await tiktokConnection.connect();
    console.log(Підключено до ефіру: ${cleanUser});
    io.emit('status', { connected: true, username: cleanUser });

    tiktokConnection.on(WebcastEvent.GIFT, (data) => {
      if (data.giftType === 1 && !data.repeatEnd) return;

      const count = data.repeatCount || 1;
      const name = (data.giftDetails?.giftName  data.giftName  '').toLowerCase();
      const id = data.giftId;

      if (name.includes('rose')  name.includes('троянд')  id === 5655) {
        io.emit('addApples', { count: 5 * count });
      } else if (name.includes('doughnut')  name.includes('donut')  name.includes('пончик') || id === 5879) {
        io.emit('addApples', { count: 50 * count });
      } else if (name.includes('galaxy')  name.includes('галактик')  id === 5658) {
        io.emit('addApples', { count: 150 * count });
      } else if (name === 'gg'  name.includes('gg')  id === 6064) {
        io.emit('spawnTrap', { count: count });
      } else {
        const coins = (data.giftDetails?.diamondCount  data.diamondCount  1) * count;
        io.emit('addApples', { count: Math.max(2, coins * 3) });
      }
    });

    tiktokConnection.on(WebcastEvent.FOLLOW, () => {
      io.emit('addApples', { count: 10 });
    });

    tiktokConnection.on(WebcastEvent.LIKE, (data) => {
      likeBuffer += (data.likeCount || 1);
      if (likeBuffer >= 100) {
        const packs = Math.floor(likeBuffer / 100);
        likeBuffer = likeBuffer % 100;
        io.emit('addApples', { count: packs * 2 });
      }
    });

    tiktokConnection.on('disconnected', () => {
      io.emit('status', { connected: false, error: 'З’єднання з ефіром розірвано' });
    });

  } catch (err) {
    console.error('Помилка підключення:', err);
    io.emit('status', {
      connected: false,
      error: 'Не вдалося підключитися. Перевір, чи йде зараз ефір, або вкажи Session ID.'
    });
  }
}

io.on('connection', (socket) => {
  socket.on('joinStream', ({ username, sessionId }) => {
    connectToTikTok(username, sessionId);
  });
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => console.log(Сервер працює на порту ${PORT}));
