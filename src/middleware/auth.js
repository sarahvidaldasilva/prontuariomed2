const jwt = require('jsonwebtoken');
const db = require('../db/database');

const JWT_SECRET = process.env.JWT_SECRET || 'prontuariomed-secret-change-in-production';

function authMiddleware(req, res, next) {
  const token = req.headers.authorization?.replace('Bearer ', '');
  if (!token) return res.status(401).json({ erro: 'Não autenticado' });

  try {
    const payload = jwt.verify(token, JWT_SECRET);
    const user = db.get('users').find({ id: payload.id, ativo: true }).value();
    if (!user) return res.status(401).json({ erro: 'Usuário não encontrado' });
    const { senha_hash, ...safe } = user;
    req.user = safe;
    next();
  } catch {
    return res.status(401).json({ erro: 'Token inválido' });
  }
}

function requireRole(...roles) {
  return (req, res, next) => {
    if (!roles.includes(req.user?.role)) return res.status(403).json({ erro: 'Acesso negado' });
    next();
  };
}

function gerarToken(user) {
  return jwt.sign({ id: user.id, role: user.role }, JWT_SECRET, { expiresIn: '8h' });
}

module.exports = { authMiddleware, requireRole, gerarToken };
