const express = require('express');
const bcrypt = require('bcryptjs');
const { v4: uuidv4 } = require('uuid');
const { body, validationResult } = require('express-validator');
const db = require('../db/database');
const { gerarToken } = require('../middleware/auth');

const router = express.Router();

function limparCPF(cpf) { return cpf.replace(/\D/g, ''); }

function validarCPF(cpf) {
  cpf = limparCPF(cpf);
  if (cpf.length !== 11 || /^(\d)\1{10}$/.test(cpf)) return false;
  let soma = 0;
  for (let i = 0; i < 9; i++) soma += parseInt(cpf[i]) * (10 - i);
  let resto = (soma * 10) % 11;
  if (resto === 10 || resto === 11) resto = 0;
  if (resto !== parseInt(cpf[9])) return false;
  soma = 0;
  for (let i = 0; i < 10; i++) soma += parseInt(cpf[i]) * (11 - i);
  resto = (soma * 10) % 11;
  if (resto === 10 || resto === 11) resto = 0;
  return resto === parseInt(cpf[10]);
}

function registrarLog(userId, acao, detalhe, ip) {
  db.get('logs').push({
    id: uuidv4(), user_id: userId, acao, detalhe, ip,
    criado_em: new Date().toISOString()
  }).write();
}

// POST /api/auth/register
router.post('/register', [
  body('cpf').notEmpty(),
  body('nome').isLength({ min: 3 }),
  body('senha').isLength({ min: 6 }),
  body('role').isIn(['paciente', 'medico'])
], async (req, res) => {
  const erros = validationResult(req);
  if (!erros.isEmpty()) return res.status(400).json({ erro: 'Dados inválidos' });

  const { cpf, nome, email, senha, role } = req.body;
  const cpfLimpo = limparCPF(cpf);

  if (!validarCPF(cpfLimpo)) return res.status(400).json({ erro: 'CPF inválido' });

  const existe = db.get('users').find({ cpf: cpfLimpo }).value();
  if (existe) return res.status(409).json({ erro: 'CPF já cadastrado' });

  const senhaHash = await bcrypt.hash(senha, 12);
  const id = uuidv4();
  db.get('users').push({
    id, cpf: cpfLimpo, nome, email: email || null,
    senha_hash: senhaHash, role, ativo: true,
    criado_em: new Date().toISOString()
  }).write();

  registrarLog(id, 'CADASTRO', `Novo usuário: ${role}`, req.ip);
  const token = gerarToken({ id, role });
  res.status(201).json({ token, usuario: { id, cpf: cpfLimpo, nome, role } });
});

// POST /api/auth/login
router.post('/login', [
  body('cpf').notEmpty(),
  body('senha').notEmpty()
], async (req, res) => {
  const erros = validationResult(req);
  if (!erros.isEmpty()) return res.status(400).json({ erro: 'Dados inválidos' });

  const { cpf, senha } = req.body;
  const cpfLimpo = limparCPF(cpf);
  const user = db.get('users').find({ cpf: cpfLimpo, ativo: true }).value();

  if (!user) return res.status(401).json({ erro: 'CPF ou senha incorretos' });

  const senhaOk = await bcrypt.compare(senha, user.senha_hash);
  if (!senhaOk) {
    registrarLog(user.id, 'LOGIN_FALHOU', 'Senha incorreta', req.ip);
    return res.status(401).json({ erro: 'CPF ou senha incorretos' });
  }

  db.get('users').find({ id: user.id }).assign({ ultimo_login: new Date().toISOString() }).write();
  registrarLog(user.id, 'LOGIN', 'Login realizado', req.ip);
  const token = gerarToken(user);
  res.json({ token, usuario: { id: user.id, cpf: user.cpf, nome: user.nome, role: user.role } });
});

// GET /api/auth/me
router.get('/me', require('../middleware/auth').authMiddleware, (req, res) => {
  res.json({ usuario: req.user });
});

module.exports = router;
