const socket = io();

let conversaAtiva = null;
let conversas = {};
let naoLidas = {};

/* =============================================
   LOGIN
   ============================================= */
function fazerLogin() {
  const senha = document.getElementById('loginSenha').value;
  if (!senha) return;
  socket.emit('admin:login', senha);
}

socket.on('admin:login:ok', () => {
  document.getElementById('loginScreen').style.display = 'none';
  document.getElementById('painelPrincipal').style.display = 'flex';
});

socket.on('admin:login:erro', () => {
  const erro = document.getElementById('loginErro');
  erro.textContent = '❌ Senha incorreta!';
  document.getElementById('loginSenha').value = '';
  setTimeout(() => erro.textContent = '', 3000);
});

/* =============================================
   CARREGAR CONVERSAS EXISTENTES
   ============================================= */
socket.on('admin:conversas', (dados) => {
  conversas = dados;
  Object.values(dados).forEach(c => renderizarConversa(c));
});

/* =============================================
   NOVA CONVERSA
   ============================================= */
socket.on('admin:nova:conversa', (conversa) => {
  conversas[conversa.uid] = conversa;
  naoLidas[conversa.uid] = (naoLidas[conversa.uid] || 0);
  renderizarConversa(conversa);
  mostrarToast(`💬 <strong>${conversa.nome}</strong> iniciou um chat!`);
});

/* =============================================
   CLIENTE VOLTOU (reconectou)
   ============================================= */
socket.on('admin:cliente:voltou', ({ uid, conversa }) => {
  conversas[uid] = conversa;
  renderizarConversa(conversa);

  const item = document.getElementById('conv-' + uid);
  if (item) item.classList.remove('conversa-inativo');

  if (conversaAtiva === uid) {
    const detalhe = document.getElementById('chatDetalheAtivo');
    if (detalhe) {
      detalhe.textContent = '● Online agora';
      detalhe.style.color = 'var(--green)';
    }
  }
});

/* =============================================
   NOVA MENSAGEM DO CLIENTE
   ============================================= */
socket.on('admin:msg', ({ uid, msg }) => {
  if (conversas[uid]) {
    conversas[uid].msgs.push(msg);
  }

  if (conversaAtiva !== uid) {
    naoLidas[uid] = (naoLidas[uid] || 0) + 1;
    atualizarBadge(uid);
    mostrarToast(`💬 <strong>${conversas[uid]?.nome || 'Cliente'}</strong>: ${msg.texto}`);
  } else {
    adicionarMsgAdmin(msg, false);
    rolarAdmin();
  }

  atualizarPreview(uid, msg.texto);
});

/* =============================================
   NOTIFICAÇÃO SONORA
   ============================================= */
socket.on('admin:notificacao', () => {
  try {
    const som = document.getElementById('notifSom');
    som.currentTime = 0;
    som.play().catch(() => {});
  } catch(e) {}

  document.title = '🔔 Nova mensagem — Robux VIP';
  setTimeout(() => document.title = 'Painel de Atendimento — Robux VIP', 3000);
});

/* =============================================
   CLIENTE SAIU
   ============================================= */
socket.on('admin:cliente:saiu', ({ uid }) => {
  if (conversas[uid]) {
    conversas[uid].ativo = false;
  }
  const item = document.getElementById('conv-' + uid);
  if (item) item.classList.add('conversa-inativo');

  if (conversaAtiva === uid) {
    const detalhe = document.getElementById('chatDetalheAtivo');
    if (detalhe) {
      detalhe.textContent = 'Cliente encerrou a conversa';
      detalhe.style.color = 'var(--red)';
    }
  }
});

/* =============================================
   CLIENTE RENOMEADO
   ============================================= */
socket.on('admin:cliente:renomeado', ({ uid, nome }) => {
  if (conversas[uid]) conversas[uid].nome = nome;
  const el = document.querySelector(`#conv-${uid} .conversa-nome span`);
  if (el) el.textContent = nome;
  if (conversaAtiva === uid) {
    document.getElementById('chatNomeAtivo').textContent = nome;
  }
});

/* =============================================
   RENDERIZAR CONVERSA NA SIDEBAR
   ============================================= */
function renderizarConversa(c) {
  const lista = document.getElementById('conversasLista');

  const semConv = lista.querySelector('.sem-conversas');
  if (semConv) semConv.remove();

  document.getElementById('conv-' + c.uid)?.remove();

  const hora = new Date(c.inicio).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
  const ultimaMsg = c.msgs.length > 0 ? c.msgs[c.msgs.length - 1].texto : 'Chat iniciado';

  const div = document.createElement('div');
  div.className = 'conversa-item' + (!c.ativo ? ' conversa-inativo' : '');
  div.id = 'conv-' + c.uid;
  div.onclick = () => abrirConversa(c.uid);
  div.innerHTML = `
    <div class="conversa-nome">
      <span>${c.nome}</span>
      <span class="conversa-hora">${hora}</span>
    </div>
    <div class="conversa-preview" id="preview-${c.uid}">${ultimaMsg}</div>
  `;

  lista.prepend(div);
}

/* =============================================
   ABRIR CONVERSA
   ============================================= */
function abrirConversa(uid) {
  conversaAtiva = uid;
  naoLidas[uid] = 0;

  document.getElementById('badge-' + uid)?.remove();

  document.querySelectorAll('.conversa-item').forEach(i => i.classList.remove('ativa'));
  document.getElementById('conv-' + uid)?.classList.add('ativa');

  const c = conversas[uid];
  if (!c) return;

  document.getElementById('chatVazio').style.display = 'none';
  document.getElementById('chatAtivo').style.display = 'flex';

  document.getElementById('chatNomeAtivo').textContent = c.nome;
  const detalhe = document.getElementById('chatDetalheAtivo');
  detalhe.style.color = c.ativo ? 'var(--green)' : 'var(--red)';
  detalhe.textContent = c.ativo ? '● Online agora' : 'Desconectado';

  const msgs = document.getElementById('chatMsgsAdmin');
  msgs.innerHTML = '';

  const dataDiv = document.createElement('div');
  dataDiv.className = 'msg-data';
  dataDiv.textContent = new Date(c.inicio).toLocaleDateString('pt-BR', { day: '2-digit', month: 'long' });
  msgs.appendChild(dataDiv);

  c.msgs.forEach(msg => adicionarMsgAdmin(msg, false));
  rolarAdmin();

  setTimeout(() => document.getElementById('chatInputAdmin')?.focus(), 100);
}

/* =============================================
   ADICIONAR MENSAGEM NA ÁREA DO CHAT
   ============================================= */
function adicionarMsgAdmin(msg, rolar = true) {
  const msgs = document.getElementById('chatMsgsAdmin');
  if (!msgs) return;

  const div = document.createElement('div');
  div.className = `msg-admin ${msg.de}`;
  div.innerHTML = `
    <div class="msg-admin-bubble">${escapeHtml(msg.texto)}</div>
    <span class="msg-admin-hora">${msg.hora}${msg.de === 'suporte' ? ' ✓✓' : ''}</span>
  `;
  msgs.appendChild(div);
  if (rolar) rolarAdmin();
}

/* =============================================
   ADMIN ENVIANDO RESPOSTA
   ============================================= */
function adminEnviar() {
  const input = document.getElementById('chatInputAdmin');
  const texto = input.value.trim();
  if (!texto || !conversaAtiva) return;

  socket.emit('admin:responder', {
    uid: conversaAtiva,
    texto
  });

  const msg = {
    de: 'suporte',
    texto,
    hora: horaAtual()
  };

  if (conversas[conversaAtiva]) {
    conversas[conversaAtiva].msgs.push(msg);
  }

  adicionarMsgAdmin(msg);
  atualizarPreview(conversaAtiva, texto);

  input.value = '';
  input.style.height = 'auto';
}

function adminKeyDown(e) {
  if (e.key === 'Enter' && !e.shiftKey) {
    e.preventDefault();
    adminEnviar();
  }
}

function autoResizeAdmin(el) {
  el.style.height = 'auto';
  el.style.height = Math.min(el.scrollHeight, 120) + 'px';
}

let digitandoTimeout = null;
function adminDigitando() {
  if (!conversaAtiva) return;
  socket.emit('admin:digitando', { uid: conversaAtiva });
  clearTimeout(digitandoTimeout);
}

/* =============================================
   ENCERRAR CONVERSA
   ============================================= */
function encerrarConversa() {
  if (!conversaAtiva) return;
  if (!confirm('Encerrar esta conversa?')) return;
  conversaAtiva = null;
  document.getElementById('chatVazio').style.display = 'flex';
  document.getElementById('chatAtivo').style.display = 'none';
  document.querySelectorAll('.conversa-item').forEach(i => i.classList.remove('ativa'));
}

/* =============================================
   FILTRAR CONVERSAS
   ============================================= */
function filtrarConversas() {
  const q = document.getElementById('buscaConversa').value.toLowerCase();
  document.querySelectorAll('.conversa-item').forEach(item => {
    const nome = item.querySelector('.conversa-nome span')?.textContent.toLowerCase() || '';
    item.style.display = nome.includes(q) ? '' : 'none';
  });
}

/* =============================================
   ATUALIZAR PREVIEW E BADGE
   ============================================= */
function atualizarPreview(uid, texto) {
  const el = document.getElementById('preview-' + uid);
  if (el) el.textContent = texto;
}

function atualizarBadge(uid) {
  const item = document.getElementById('conv-' + uid);
  if (!item) return;

  let badge = document.getElementById('badge-' + uid);
  if (!badge) {
    badge = document.createElement('div');
    badge.className = 'conversa-badge';
    badge.id = 'badge-' + uid;
    item.appendChild(badge);
  }
  badge.textContent = naoLidas[uid] || '';
}

/* =============================================
   TOAST DE NOTIFICAÇÃO
   ============================================= */
function mostrarToast(html) {
  const toast = document.createElement('div');
  toast.className = 'notif-toast';
  toast.innerHTML = `<i class="fas fa-comment-dots"></i><div class="notif-toast-txt">${html}</div>`;
  document.body.appendChild(toast);
  setTimeout(() => toast.remove(), 4000);
}

/* =============================================
   UTILITÁRIOS
   ============================================= */
function rolarAdmin() {
  const msgs = document.getElementById('chatMsgsAdmin');
  if (msgs) msgs.scrollTop = msgs.scrollHeight;
}

function horaAtual() {
  const d = new Date();
  return d.getHours().toString().padStart(2,'0') + ':' + d.getMinutes().toString().padStart(2,'0');
}

function escapeHtml(t) {
  if (!t) return '';
  return t.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
}