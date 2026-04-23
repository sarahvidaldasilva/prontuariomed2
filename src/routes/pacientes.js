const express = require('express');
const db = require('../db/database');
const { authMiddleware, requireRole } = require('../middleware/auth');

const router = express.Router();
router.use(authMiddleware);

// GET /api/pacientes/me/stats
router.get('/me/stats', (req, res) => {
  const arquivos = db.get('arquivos').filter({ paciente_id: req.user.id }).value();
  res.json({
    total: arquivos.length,
    exames: arquivos.filter(a => a.categoria === 'exame').length,
    relatorios: arquivos.filter(a => a.categoria === 'relatorio').length,
    receituarios: arquivos.filter(a => a.categoria === 'receituario').length,
    videos: arquivos.filter(a => a.categoria === 'video').length
  });
});

// GET /api/pacientes/me/logs
router.get('/me/logs', (req, res) => {
  const logs = db.get('logs')
    .filter({ user_id: req.user.id })
    .value()
    .sort((a, b) => new Date(b.criado_em) - new Date(a.criado_em))
    .slice(0, 50);
  res.json(logs);
});

// GET /api/pacientes — lista todos os pacientes (médico)
router.get('/', requireRole('medico'), (req, res) => {
  const pacientes = db.get('users').filter({ role: 'paciente', ativo: true }).value();
  const arquivos = db.get('arquivos').value();

  const result = pacientes.map(p => ({
    id: p.id, cpf: p.cpf, nome: p.nome, email: p.email,
    criado_em: p.criado_em, ultimo_login: p.ultimo_login,
    total_arquivos: arquivos.filter(a => a.paciente_id === p.id).length
  })).sort((a, b) => a.nome.localeCompare(b.nome));

  res.json(result);
});

// GET /api/pacientes/:id
router.get('/:id', (req, res) => {
  if (req.user.role !== 'medico' && req.user.id !== req.params.id)
    return res.status(403).json({ erro: 'Acesso negado' });

  const paciente = db.get('users').find({ id: req.params.id, ativo: true }).value();
  if (!paciente) return res.status(404).json({ erro: 'Paciente não encontrado' });

  const { senha_hash, ...safe } = paciente;
  res.json(safe);
});

module.exports = router;
