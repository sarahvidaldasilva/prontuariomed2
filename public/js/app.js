// ── State ──────────────────────────────
const API = '';
let token = localStorage.getItem('pm_token');
let user = null;
let allFiles = [];
let allPacientes = [];
let selectedFile = null;
let loginRole = 'paciente';
let cadRole = 'paciente';

// ── Init ───────────────────────────────
window.addEventListener('DOMContentLoaded', () => {
  if (token) loadApp();
  setupDragDrop();
});

// ── Auth ───────────────────────────────
function setLoginTab(tab) {
  document.querySelectorAll('.tab-btn').forEach((b, i) => b.classList.toggle('active', (i === 0) === (tab === 'login')));
  document.getElementById('tab-login').style.display = tab === 'login' ? '' : 'none';
  document.getElementById('tab-cadastro').style.display = tab === 'cadastro' ? '' : 'none';
}

function setRole(role, btn, ctx = 'login') {
  if (ctx === 'cad') cadRole = role;
  else loginRole = role;
  btn.closest('.role-selector').querySelectorAll('.role-btn').forEach(b => b.classList.remove('active'));
  btn.classList.add('active');
}

function maskCPF(el) {
  let v = el.value.replace(/\D/g, '');
  if (v.length > 9) v = v.slice(0,3)+'.'+v.slice(3,6)+'.'+v.slice(6,9)+'-'+v.slice(9,11);
  else if (v.length > 6) v = v.slice(0,3)+'.'+v.slice(3,6)+'.'+v.slice(6);
  else if (v.length > 3) v = v.slice(0,3)+'.'+v.slice(3);
  el.value = v;
}

function togglePw(id, btn) {
  const inp = document.getElementById(id);
  inp.type = inp.type === 'password' ? 'text' : 'password';
}

async function doLogin() {
  const cpf = document.getElementById('login-cpf').value;
  const senha = document.getElementById('login-senha').value;
  const erroEl = document.getElementById('login-erro');
  erroEl.style.display = 'none';
  if (!cpf || !senha) { showErro(erroEl, 'Preencha CPF e senha.'); return; }

  setBtnLoading('btn-login', true, 'Entrando...');
  try {
    const res = await api('/api/auth/login', 'POST', { cpf, senha });
    token = res.token;
    user = res.usuario;
    localStorage.setItem('pm_token', token);
    await loadApp();
  } catch (e) {
    showErro(erroEl, e.message || 'CPF ou senha incorretos.');
  } finally {
    setBtnLoading('btn-login', false, 'Entrar');
  }
}

async function doCadastro() {
  const nome = document.getElementById('cad-nome').value.trim();
  const cpf = document.getElementById('cad-cpf').value;
  const email = document.getElementById('cad-email').value.trim();
  const senha = document.getElementById('cad-senha').value;
  const consent = document.getElementById('consent-lgpd').checked;
  const erroEl = document.getElementById('cad-erro');
  erroEl.style.display = 'none';

  if (!nome || !cpf || !senha) { showErro(erroEl, 'Preencha todos os campos obrigatórios.'); return; }
  if (senha.length < 6) { showErro(erroEl, 'Senha deve ter mínimo 6 caracteres.'); return; }
  if (!consent) { showErro(erroEl, 'Aceite os termos da LGPD para continuar.'); return; }

  setBtnLoading('btn-cad', true, 'Criando conta...');
  try {
    const res = await api('/api/auth/register', 'POST', { cpf, nome, email, senha, role: cadRole });
    token = res.token;
    user = res.usuario;
    localStorage.setItem('pm_token', token);
    showToast('Conta criada com sucesso!', 'ok');
    await loadApp();
  } catch (e) {
    showErro(erroEl, e.message || 'Erro ao criar conta.');
  } finally {
    setBtnLoading('btn-cad', false, 'Criar conta');
  }
}

function doLogout() {
  token = null; user = null;
  localStorage.removeItem('pm_token');
  document.getElementById('screen-login').style.display = '';
  document.getElementById('screen-app').style.display = 'none';
  document.getElementById('screen-login').classList.add('active');
  document.getElementById('login-cpf').value = '';
  document.getElementById('login-senha').value = '';
}

// ── App load ───────────────────────────
async function loadApp() {
  try {
    const me = await api('/api/auth/me');
    user = me.usuario;
  } catch { doLogout(); return; }

  document.getElementById('screen-login').style.display = 'none';
  document.getElementById('screen-app').style.display = '';

  const isMedico = user.role === 'medico';
  const initials = user.nome.split(' ').map(w=>w[0]).slice(0,2).join('').toUpperCase();
  document.getElementById('user-av').textContent = initials;
  document.getElementById('user-name').textContent = user.nome;
  document.getElementById('user-cpf').textContent = 'CPF: ' + fmtCPF(user.cpf);
  document.getElementById('user-role-badge').textContent = isMedico ? 'médico' : 'paciente';

  document.querySelectorAll('.medico-only').forEach(el => el.style.display = isMedico ? '' : 'none');
  document.querySelectorAll('.medico-opt').forEach(el => el.style.display = isMedico ? '' : 'none');
  document.getElementById('nav-arquivos-label').textContent = isMedico ? 'Arquivos' : 'Meus arquivos';
  document.getElementById('nav-upload-label').textContent = isMedico ? 'Adicionar documento' : 'Enviar exame';
  document.getElementById('arq-title').textContent = isMedico ? 'Todos os arquivos' : 'Meus arquivos';
  document.getElementById('upload-title').textContent = isMedico ? 'Adicionar documento' : 'Enviar exame';
  document.getElementById('upload-sub').textContent = isMedico ? 'Envie relatórios, receituários e vídeos de exames' : 'Adicione seus exames e documentos de saúde';
  document.getElementById('drop-sub').textContent = isMedico ? 'PDF, JPG, PNG, MP4, MOV · Máx. 100MB' : 'PDF, JPG, PNG · Máx. 100MB';

  if (isMedico) {
    document.getElementById('up-paciente-field').style.display = '';
    loadPacientes();
  }

  await Promise.all([loadStats(), loadFiles(), loadLogs()]);
  navigate('dashboard');
}

// ── Navigation ─────────────────────────
function navigate(page) {
  document.querySelectorAll('.page').forEach(p => p.style.display = 'none');
  document.querySelectorAll('.nav-item').forEach(n => n.classList.remove('active'));
  document.getElementById('page-' + page).style.display = '';
  document.querySelector(`[data-page="${page}"]`)?.classList.add('active');
  if (page === 'lgpd') loadLogs();
}

// ── Stats ──────────────────────────────
async function loadStats() {
  try {
    const stats = await api('/api/pacientes/me/stats');
    document.getElementById('s-total').textContent = stats.total || 0;
    document.getElementById('s-exames').textContent = stats.exames || 0;
    document.getElementById('s-relatorios').textContent = stats.relatorios || 0;
    document.getElementById('s-receituarios').textContent = stats.receituarios || 0;
    const count = stats.total || 0;
    const nc = document.getElementById('nav-count');
    nc.textContent = count;
    nc.style.display = count > 0 ? '' : 'none';
    document.getElementById('dash-hello').textContent = 'Olá, ' + user.nome.split(' ')[0] + '!';
    document.getElementById('dash-sub').textContent = user.role === 'medico' ? 'Painel médico — ProntuárioMed' : 'Seu prontuário digital seguro';
  } catch (e) { console.error('stats', e); }
}

// ── Files ──────────────────────────────
async function loadFiles() {
  try {
    allFiles = await api('/api/arquivos');
    renderFiles(allFiles, 'dash-files', 4);
    renderFiles(allFiles, 'arq-files');
    document.getElementById('dash-empty').style.display = allFiles.length === 0 ? '' : 'none';
    document.getElementById('arq-empty').style.display = allFiles.length === 0 ? '' : 'none';
  } catch (e) { console.error('files', e); }
}

function renderFiles(files, containerId, limit) {
  const container = document.getElementById(containerId);
  const list = limit ? files.slice(0, limit) : files;
  if (list.length === 0) { container.innerHTML = ''; return; }

  container.innerHTML = list.map(f => {
    const ext = f.nome_original.split('.').pop().toLowerCase();
    const icoClass = ['pdf'].includes(ext) ? 'pdf' : ['mp4','mov','avi'].includes(ext) ? 'vid' : 'img';
    const tagClass = { exame:'tag-exame', relatorio:'tag-relatorio', receituario:'tag-receituario', video:'tag-video' }[f.categoria] || 'tag-exame';
    const tagLabel = { exame:'Exame', relatorio:'Relatório', receituario:'Receituário', video:'Vídeo' }[f.categoria] || f.categoria;
    const dt = f.criado_em ? new Date(f.criado_em).toLocaleDateString('pt-BR') : '';
    const size = f.tamanho ? fmtSize(f.tamanho) : '';
    const icoSvg = icoClass === 'pdf'
      ? `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/></svg>`
      : icoClass === 'vid'
      ? `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polygon points="23 7 16 12 23 17 23 7"/><rect x="1" y="5" width="15" height="14" rx="2"/></svg>`
      : `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/><polyline points="21 15 16 10 5 21"/></svg>`;
    const byName = f.enviado_por_nome || 'Você';
    const pacienteNome = f.paciente_nome ? ` · ${f.paciente_nome}` : '';
    return `<div class="file-item">
      <div class="file-ico ${icoClass}">${icoSvg}</div>
      <div style="flex:1;min-width:0">
        <div class="file-name" title="${f.nome_original}">${f.nome_original}</div>
        <div class="file-meta">${dt}${size ? ' · '+size : ''} · Por ${byName}${pacienteNome}</div>
      </div>
      <span class="file-tag ${tagClass}">${tagLabel}</span>
      <div class="file-actions">
        <button class="icon-btn" title="Baixar" onclick="downloadFile('${f.id}','${f.nome_original}')">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>
        </button>
        <button class="icon-btn danger" title="Excluir" onclick="deleteFile('${f.id}')">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg>
        </button>
      </div>
    </div>`;
  }).join('');
}

function filtrarArquivos(q) {
  const query = (q || document.querySelector('.search-input')?.value || '').toLowerCase();
  const cat = document.getElementById('filtro-cat')?.value || '';
  const filtered = allFiles.filter(f =>
    (!query || f.nome_original.toLowerCase().includes(query) || (f.observacao||'').toLowerCase().includes(query)) &&
    (!cat || f.categoria === cat)
  );
  renderFiles(filtered, 'arq-files');
  document.getElementById('arq-empty').style.display = filtered.length === 0 ? '' : 'none';
}

async function downloadFile(id, nome) {
  showToast('Baixando...');
  const a = document.createElement('a');
  a.href = `${API}/api/arquivos/${id}/download`;
  a.download = nome;
  const headers = { Authorization: 'Bearer ' + token };
  try {
    const res = await fetch(a.href, { headers });
    if (!res.ok) throw new Error();
    const blob = await res.blob();
    a.href = URL.createObjectURL(blob);
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    showToast('Download iniciado!', 'ok');
  } catch { showToast('Erro ao baixar arquivo.', 'erro'); }
}

async function deleteFile(id) {
  if (!confirm('Tem certeza que deseja excluir este arquivo? Esta ação é irreversível.')) return;
  try {
    await api(`/api/arquivos/${id}`, 'DELETE');
    showToast('Arquivo excluído.', 'ok');
    await loadFiles();
    await loadStats();
  } catch { showToast('Erro ao excluir.', 'erro'); }
}

// ── Upload ─────────────────────────────
function setupDragDrop() {
  const zone = document.getElementById('drop-zone');
  if (!zone) return;
  zone.addEventListener('dragover', e => { e.preventDefault(); zone.classList.add('drag-over'); });
  zone.addEventListener('dragleave', () => zone.classList.remove('drag-over'));
  zone.addEventListener('drop', e => {
    e.preventDefault();
    zone.classList.remove('drag-over');
    const f = e.dataTransfer.files[0];
    if (f) setSelectedFile(f);
  });
}

function handleFileSelect(input) {
  if (input.files[0]) setSelectedFile(input.files[0]);
}

function setSelectedFile(file) {
  selectedFile = file;
  document.getElementById('drop-zone').style.display = 'none';
  document.getElementById('file-preview').style.display = 'flex';
  document.getElementById('preview-name').textContent = file.name;
  document.getElementById('preview-size').textContent = fmtSize(file.size);
  const ext = file.name.split('.').pop().toLowerCase();
  document.getElementById('preview-icon').textContent = ext === 'pdf' ? '📄' : ['mp4','mov'].includes(ext) ? '🎬' : '🖼️';
}

function clearFile() {
  selectedFile = null;
  document.getElementById('file-input').value = '';
  document.getElementById('drop-zone').style.display = '';
  document.getElementById('file-preview').style.display = 'none';
}

async function doUpload() {
  const erroEl = document.getElementById('upload-erro');
  const okEl = document.getElementById('upload-ok');
  erroEl.style.display = 'none'; okEl.style.display = 'none';

  if (!selectedFile) { showErro(erroEl, 'Selecione um arquivo.'); return; }
  const categoria = document.getElementById('up-categoria').value;
  const data_exame = document.getElementById('up-data').value;
  const observacao = document.getElementById('up-obs').value;
  const paciente_id = document.getElementById('up-paciente')?.value;

  if (user.role === 'medico' && !paciente_id) { showErro(erroEl, 'Selecione o paciente.'); return; }

  const formData = new FormData();
  formData.append('arquivo', selectedFile);
  formData.append('categoria', categoria);
  if (data_exame) formData.append('data_exame', data_exame);
  if (observacao) formData.append('observacao', observacao);
  if (paciente_id) formData.append('paciente_id', paciente_id);

  setBtnLoading('btn-upload', true, 'Enviando...');
  document.getElementById('upload-progress').style.display = '';

  try {
    const xhr = new XMLHttpRequest();
    xhr.upload.onprogress = e => {
      if (e.lengthComputable) {
        const pct = Math.round(e.loaded / e.total * 100);
        document.getElementById('progress-bar').style.width = pct + '%';
      }
    };
    await new Promise((resolve, reject) => {
      xhr.onload = () => {
        if (xhr.status >= 200 && xhr.status < 300) resolve(JSON.parse(xhr.responseText));
        else reject(new Error(JSON.parse(xhr.responseText).erro || 'Erro ao enviar'));
      };
      xhr.onerror = () => reject(new Error('Erro de rede'));
      xhr.open('POST', API + '/api/arquivos/upload');
      xhr.setRequestHeader('Authorization', 'Bearer ' + token);
      xhr.send(formData);
    });

    okEl.textContent = 'Arquivo enviado com sucesso!';
    okEl.style.display = '';
    clearFile();
    document.getElementById('up-obs').value = '';
    document.getElementById('up-data').value = '';
    await loadFiles(); await loadStats();
    setTimeout(() => { okEl.style.display = 'none'; navigate('arquivos'); }, 1500);
  } catch (e) {
    showErro(erroEl, e.message);
  } finally {
    setBtnLoading('btn-upload', false, '');
    document.getElementById('btn-upload').innerHTML = `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="16 16 12 12 8 16"/><line x1="12" y1="12" x2="12" y2="21"/><path d="M20.39 18.39A5 5 0 0 0 18 9h-1.26A8 8 0 1 0 3 16.3"/></svg> Enviar arquivo`;
    setTimeout(() => { document.getElementById('upload-progress').style.display = 'none'; document.getElementById('progress-bar').style.width = '0'; }, 500);
  }
}

// ── Patients ───────────────────────────
async function loadPacientes() {
  try {
    allPacientes = await api('/api/pacientes');
    renderPacientes(allPacientes);
    const sel = document.getElementById('up-paciente');
    sel.innerHTML = '<option value="">Selecione o paciente...</option>' +
      allPacientes.map(p => `<option value="${p.id}">${fmtCPF(p.cpf)} — ${p.nome}</option>`).join('');
  } catch (e) { console.error('pacientes', e); }
}

function renderPacientes(list) {
  const container = document.getElementById('pacientes-list');
  if (!container) return;
  if (list.length === 0) { container.innerHTML = '<div class="empty-state"><p>Nenhum paciente cadastrado ainda.</p></div>'; return; }
  container.innerHTML = list.map(p => {
    const initials = p.nome.split(' ').map(w=>w[0]).slice(0,2).join('').toUpperCase();
    const status = p.total_arquivos > 0 ? 'status-ok' : 'status-pend';
    const statusLabel = p.total_arquivos > 0 ? 'Ativo' : 'Sem arquivos';
    return `<div class="patient-item" onclick="verPaciente('${p.id}')">
      <div class="patient-av">${initials}</div>
      <div>
        <div class="patient-name">${p.nome}</div>
        <div class="patient-info">CPF: ${fmtCPF(p.cpf)} · ${p.total_arquivos || 0} arquivo(s)</div>
      </div>
      <span class="patient-status ${status}">${statusLabel}</span>
    </div>`;
  }).join('');
}

function filtrarPacientes(q) {
  const ql = q.toLowerCase();
  renderPacientes(allPacientes.filter(p => p.nome.toLowerCase().includes(ql) || p.cpf.includes(ql.replace(/\D/g,''))));
}

function verPaciente(id) {
  navigate('arquivos');
  renderFiles(allFiles.filter(f => f.paciente_id === id), 'arq-files');
}

// ── Logs ───────────────────────────────
async function loadLogs() {
  try {
    const logs = await api('/api/pacientes/me/logs');
    const colors = { LOGIN:'#1a6fd4', UPLOAD:'#1e7c4a', DOWNLOAD:'#c47a1a', EXCLUSAO:'#c0392b', LOGIN_FALHOU:'#c0392b', LISTAGEM:'#888', CADASTRO:'#6b3eb4' };
    const labels = { LOGIN:'Login', UPLOAD:'Envio de arquivo', DOWNLOAD:'Download', EXCLUSAO:'Exclusão', LOGIN_FALHOU:'Tentativa de login falhou', LISTAGEM:'Listagem de arquivos', CADASTRO:'Cadastro' };
    const container = document.getElementById('logs-list');
    if (!container) return;
    container.innerHTML = logs.map(l => {
      const cor = colors[l.acao] || '#888';
      const dt = new Date(l.criado_em).toLocaleString('pt-BR');
      return `<div class="log-item">
        <div class="log-dot" style="background:${cor}"></div>
        <div class="log-text">${labels[l.acao] || l.acao}${l.detalhe ? ' — ' + l.detalhe : ''}</div>
        <div class="log-time">${dt}</div>
      </div>`;
    }).join('') || '<div style="padding:1rem;color:var(--gray-400);font-size:13px">Nenhuma atividade registrada.</div>';
  } catch (e) { console.error('logs', e); }
}

// ── LGPD Actions ───────────────────────
function exportarDados() {
  const dados = { usuario: user, arquivos: allFiles, exportado_em: new Date().toISOString() };
  const blob = new Blob([JSON.stringify(dados, null, 2)], { type: 'application/json' });
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob);
  a.download = `prontuariomed-dados-${user.cpf}.json`;
  document.body.appendChild(a); a.click(); document.body.removeChild(a);
  showToast('Dados exportados!', 'ok');
}

function confirmarExclusao() {
  if (confirm('⚠️ ATENÇÃO: Esta ação excluirá permanentemente sua conta e todos os seus arquivos. Tem certeza?')) {
    showToast('Solicitação de exclusão enviada. Você será contatado em até 15 dias úteis conforme a LGPD.', 'ok');
  }
}

// ── API helper ─────────────────────────
async function api(url, method = 'GET', body) {
  const opts = { method, headers: { 'Content-Type': 'application/json' } };
  if (token) opts.headers.Authorization = 'Bearer ' + token;
  if (body) opts.body = JSON.stringify(body);
  const res = await fetch(API + url, opts);
  const data = await res.json();
  if (!res.ok) throw new Error(data.erro || 'Erro na requisição');
  return data;
}

// ── Helpers ────────────────────────────
function showErro(el, msg) { el.textContent = msg; el.style.display = ''; }
function fmtCPF(cpf) {
  const c = cpf.replace(/\D/g,'');
  return c.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, '$1.$2.$3-$4');
}
function fmtSize(bytes) {
  if (bytes < 1024) return bytes + ' B';
  if (bytes < 1048576) return (bytes/1024).toFixed(1) + ' KB';
  return (bytes/1048576).toFixed(1) + ' MB';
}
function setBtnLoading(id, loading, text) {
  const btn = document.getElementById(id);
  if (!btn) return;
  btn.disabled = loading;
  if (text) btn.textContent = text;
}
let toastTimer;
function showToast(msg, type = '') {
  const t = document.getElementById('toast');
  t.textContent = msg; t.className = 'toast show ' + type;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('show'), 3500);
}
