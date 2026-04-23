const express = require('express');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const { v4: uuidv4 } = require('uuid');
const db = require('../db/database');
const { authMiddleware } = require('../middleware/auth');

const router = express.Router();
router.use(authMiddleware);

const UPLOAD_DIR = process.env.UPLOAD_DIR || path.join(__dirname, '../../uploads');
if (!fs.existsSync(UPLOAD_DIR)) fs.mkdirSync(UPLOAD_DIR, { recursive: true });

const TIPOS_PERMITIDOS = {
  paciente: ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'],
  medico: ['image/jpeg', 'image/png', 'image/webp', 'application/pdf', 'video/mp4', 'video/quicktime']
};

const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    const dir = path.join(UPLOAD_DIR, req.user.id);
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    cb(null, dir);
  },
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname);
    cb(null, uuidv4() + ext);
  }
});

const upload = multer({
  storage,
  limits: { fileSize: 100 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    const permitidos = TIPOS_PERMITIDOS[req.user.role] || TIPOS_PERMITIDOS.paciente;
    if (permitidos.includes(file.mimetype)) cb(null, true);
    else cb(new Error('Tipo de arquivo não permitido'));
  }
});

function registrarLog(userId, acao, detalhe, ip) {
  db.get('logs').push({ id: uuidv4(), user_id: userId, acao, detalhe, ip, criado_em: new Date().toISOString() }).write();
}

// POST /api/arquivos/upload
router.post('/upload', upload.single('arquivo'), (req, res) => {
  if (!req.file) return res.status(400).json({ erro: 'Nenhum arquivo enviado' });

  const { categoria, data_exame, observacao, paciente_id } = req.body;
  const isMedico = req.user.role === 'medico';

  let pacienteId = req.user.id;
  if (isMedico) {
    if (!paciente_id) return res.status(400).json({ erro: 'Informe o paciente' });
    const paciente = db.get('users').find({ id: paciente_id, role: 'paciente' }).value();
    if (!paciente) return res.status(404).json({ erro: 'Paciente não encontrado' });
    pacienteId = paciente_id;
  }

  const categoriasFinal = isMedico ? ['exame', 'relatorio', 'receituario', 'video'] : ['exame', 'video'];
  if (!categoriasFinal.includes(categoria)) {
    fs.unlinkSync(req.file.path);
    return res.status(400).json({ erro: 'Categoria inválida' });
  }

  const id = uuidv4();
  db.get('arquivos').push({
    id, paciente_id: pacienteId, enviado_por: req.user.id,
    nome_original: req.file.originalname, nome_arquivo: req.file.filename,
    tipo: req.file.mimetype, categoria, tamanho: req.file.size,
    data_exame: data_exame || null, observacao: observacao || null,
    criado_em: new Date().toISOString()
  }).write();

  registrarLog(req.user.id, 'UPLOAD', `Arquivo: ${req.file.originalname}`, req.ip);
  res.status(201).json({ id, mensagem: 'Arquivo enviado com sucesso' });
});

// GET /api/arquivos
router.get('/', (req, res) => {
  const { paciente_id } = req.query;
  let arquivos = db.get('arquivos').value();

  if (req.user.role === 'medico') {
    if (paciente_id) arquivos = arquivos.filter(a => a.paciente_id === paciente_id);
  } else {
    arquivos = arquivos.filter(a => a.paciente_id === req.user.id);
  }

  const users = db.get('users').value();
  const result = arquivos.map(a => ({
    ...a,
    enviado_por_nome: users.find(u => u.id === a.enviado_por)?.nome || 'Desconhecido',
    paciente_nome: users.find(u => u.id === a.paciente_id)?.nome || ''
  })).sort((a, b) => new Date(b.criado_em) - new Date(a.criado_em));

  registrarLog(req.user.id, 'LISTAGEM', 'Listou arquivos', req.ip);
  res.json(result);
});

// GET /api/arquivos/:id/download
router.get('/:id/download', (req, res) => {
  const arquivo = db.get('arquivos').find({ id: req.params.id }).value();
  if (!arquivo) return res.status(404).json({ erro: 'Arquivo não encontrado' });

  if (req.user.role !== 'medico' && arquivo.paciente_id !== req.user.id)
    return res.status(403).json({ erro: 'Acesso negado' });

  const filePath = path.join(UPLOAD_DIR, arquivo.enviado_por, arquivo.nome_arquivo);
  if (!fs.existsSync(filePath)) return res.status(404).json({ erro: 'Arquivo não encontrado no servidor' });

  registrarLog(req.user.id, 'DOWNLOAD', `Arquivo: ${arquivo.nome_original}`, req.ip);
  res.download(filePath, arquivo.nome_original);
});

// DELETE /api/arquivos/:id
router.delete('/:id', (req, res) => {
  const arquivo = db.get('arquivos').find({ id: req.params.id }).value();
  if (!arquivo) return res.status(404).json({ erro: 'Arquivo não encontrado' });

  if (req.user.role !== 'medico' && arquivo.paciente_id !== req.user.id)
    return res.status(403).json({ erro: 'Acesso negado' });

  const filePath = path.join(UPLOAD_DIR, arquivo.enviado_por, arquivo.nome_arquivo);
  if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
  db.get('arquivos').remove({ id: req.params.id }).write();

  registrarLog(req.user.id, 'EXCLUSAO', `Arquivo excluído: ${arquivo.nome_original}`, req.ip);
  res.json({ mensagem: 'Arquivo excluído' });
});

module.exports = router;
