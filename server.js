const express = require('express');
const http    = require('http');
const { Server } = require('socket.io');
const cors    = require('cors');
const path    = require('path');

const app    = express();
const server = http.createServer(app);

const io = new Server(server, {
  cors: { origin: '*', methods: ['GET', 'POST'] }
});

app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

// ⚠️ Troque a senha do painel admin
const ADMIN_SENHA = 'jsdev001479';

// Conversas em memória — chave é o clienteUID (persistente)
// { [uid]: { uid, socketId, nome, pagina, msgs, inicio, ativo } }
const conversas = {};

// Mapeia socketId atual → uid (para quando desconectar)
const socketParaUid = {};

io.on('connection', (socket) => {

  /* =============================================
     ADMIN
     ============================================= */
  socket.on('admin:login', (senha) => {
    if (senha !== ADMIN_SENHA) {
      socket.emit('admin:login:erro');
      return;
    }
    socket.join('admin');
    socket.emit('admin:login:ok');
    socket.emit('admin:conversas', conversas);
    console.log('✅ Admin conectado');
  });

  socket.on('admin:responder', ({ uid, texto }) => {
    const msg = {
      de: 'suporte',
      texto,
      hora: horaAtual()
    };
    if (conversas[uid]) {
      conversas[uid].msgs.push(msg);
      // Manda pro socket atual do cliente
      const socketId = conversas[uid].socketId;
      if (socketId) {
        io.to(socketId).emit('cliente:msg:suporte', msg);
      }
    }
    console.log(`✉️ Admin → ${uid}: ${texto}`);
  });

  socket.on('admin:digitando', ({ uid }) => {
    const socketId = conversas[uid]?.socketId;
    if (socketId) io.to(socketId).emit('cliente:suporte:digitando');
  });

  /* =============================================
     CLIENTE
     ============================================= */
  socket.on('cliente:init', ({ uid, nome, pagina }) => {
    // Registra o socket atual para este uid
    socketParaUid[socket.id] = uid;

    if (conversas[uid]) {
      // Cliente já existe — reconecta e atualiza socketId
      conversas[uid].socketId = socket.id;
      conversas[uid].ativo    = true;
      conversas[uid].nome     = nome || conversas[uid].nome;

      // Avisa admin que ele voltou
      io.to('admin').emit('admin:cliente:voltou', { uid, conversa: conversas[uid] });

      // Devolve histórico pro cliente
      socket.emit('cliente:historico', conversas[uid].msgs);

      console.log(`🔄 Cliente reconectado: ${conversas[uid].nome} (${uid})`);
    } else {
      // Cliente novo
      conversas[uid] = {
        uid,
        socketId: socket.id,
        nome:     nome || 'Visitante',
        pagina:   pagina || '/',
        msgs:     [],
        inicio:   new Date().toISOString(),
        ativo:    true
      };

      io.to('admin').emit('admin:nova:conversa', conversas[uid]);
      io.to('admin').emit('admin:notificacao');
      console.log(`💬 Novo cliente: ${conversas[uid].nome} (${uid})`);
    }

    socket.emit('cliente:ok', { uid });
  });

  socket.on('cliente:nome', ({ uid, nome }) => {
    if (conversas[uid]) {
      conversas[uid].nome = nome;
      io.to('admin').emit('admin:cliente:renomeado', { uid, nome });
    }
  });

  socket.on('cliente:msg', ({ uid, texto }) => {
    if (!conversas[uid]) return;

    const msg = {
      de:   'cliente',
      texto,
      hora: horaAtual()
    };
    conversas[uid].msgs.push(msg);

    io.to('admin').emit('admin:msg', { uid, msg });
    io.to('admin').emit('admin:notificacao');
    console.log(`📩 ${conversas[uid].nome}: ${texto}`);
  });

  /* =============================================
     DESCONEXÃO
     ============================================= */
  socket.on('disconnect', () => {
    const uid = socketParaUid[socket.id];
    if (uid && conversas[uid]) {
      conversas[uid].ativo = false;
      io.to('admin').emit('admin:cliente:saiu', { uid });
      console.log(`❌ ${conversas[uid].nome} saiu (${uid})`);
    }
    delete socketParaUid[socket.id];
  });

});

function horaAtual() {
  const d = new Date();
  return d.getHours().toString().padStart(2,'0') + ':' + d.getMinutes().toString().padStart(2,'0');
}

const PORT = process.env.PORT || 4000;
server.listen(PORT, () => {
  console.log(`🚀 Chat server rodando em http://localhost:${PORT}`);
});