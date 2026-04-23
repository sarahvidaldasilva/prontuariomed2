# ProntuárioMed 🏥

Plataforma de prontuário digital segura, LGPD compliant, com upload de exames, relatórios médicos, receituários e vídeos de exames.

## Funcionalidades

- ✅ Login e cadastro por CPF com validação real
- ✅ Dois perfis: **Paciente** e **Médico/Clínica**
- ✅ Upload de PDF, imagens (JPG, PNG) e vídeos (MP4) — médico
- ✅ Download seguro de arquivos com autenticação
- ✅ Controle de acesso por papel (paciente só vê seus arquivos)
- ✅ Log de auditoria completo (LGPD Art. 37)
- ✅ Rate limiting para proteção contra brute force
- ✅ Exportação de dados do titular (LGPD Art. 18)
- ✅ Banco SQLite com WAL mode para performance

## Stack

- **Backend**: Node.js + Express
- **Banco**: SQLite (better-sqlite3)
- **Auth**: JWT + bcrypt
- **Frontend**: HTML/CSS/JS puro (sem frameworks)
- **Deploy**: Railway

---

## Deploy no Railway (recomendado)

### 1. Crie conta no Railway
Acesse [railway.app](https://railway.app) e crie uma conta gratuita.

### 2. Instale a CLI (opcional)
```bash
npm install -g @railway/cli
railway login
```

### 3. Suba o projeto via GitHub
1. Crie um repositório no GitHub e faça push do projeto:
```bash
cd prontuariomed
git init
git add .
git commit -m "initial commit"
git remote add origin https://github.com/SEU_USUARIO/prontuariomed.git
git push -u origin main
```

2. No Railway: **New Project → Deploy from GitHub Repo** → selecione o repositório.

### 4. Configure as variáveis de ambiente no Railway
No painel do Railway → seu projeto → **Variables**, adicione:

| Variável | Valor |
|---|---|
| `JWT_SECRET` | Uma string longa e aleatória (ex: gere em [randomkeygen.com](https://randomkeygen.com)) |
| `NODE_ENV` | `production` |

> O `PORT` é definido automaticamente pelo Railway.

### 5. Configure volume persistente (IMPORTANTE!)
Para que os arquivos e banco de dados não se percam nos deploys:

Railway → seu projeto → **Add Volume**:
- Mount path: `/app/data` (banco SQLite)

Para uploads, adicione mais um volume:
- Mount path: `/app/uploads`

Adicione também as variáveis:
```
DB_PATH=/app/data/prontuario.db
UPLOAD_DIR=/app/uploads
```

### 6. Acesse o app
Railway gera uma URL como `https://prontuariomed-xxx.railway.app`.

---

## Rodar localmente

```bash
# Instalar dependências
npm install

# Copiar e editar variáveis de ambiente
cp .env.example .env
# edite o .env com seu JWT_SECRET

# Iniciar
npm start
```

Acesse `http://localhost:3000`

---

## Segurança & LGPD

| Requisito | Implementação |
|---|---|
| Autenticação forte | JWT + bcrypt (12 rounds) |
| Proteção de dados sensíveis | Acesso restrito por userId |
| Logs de auditoria | Tabela `logs` com todas as ações |
| Rate limiting | 200 req/15min geral, 10 logins/15min |
| Headers de segurança | Helmet.js |
| Consentimento explícito | Checkbox LGPD no cadastro |
| Direito de acesso | Endpoint /api/pacientes/me/logs |
| Portabilidade | Exportação JSON |
| Dados de saúde (Art. 11) | Acesso exclusivo ao titular e profissional autorizado |

---

## Estrutura do projeto

```
prontuariomed/
├── src/
│   ├── server.js          # Entry point + middlewares
│   ├── db/database.js     # SQLite setup e migrations
│   ├── middleware/auth.js  # JWT auth
│   └── routes/
│       ├── auth.js        # Login, cadastro
│       ├── arquivos.js    # Upload, download, listagem
│       └── pacientes.js   # Pacientes, stats, logs
├── public/
│   ├── index.html
│   ├── css/app.css
│   └── js/app.js
├── railway.json
├── nixpacks.toml
└── .env.example
```

---

## Próximos passos sugeridos

- [ ] Envio de e-mail de confirmação de cadastro (Nodemailer + SMTP)
- [ ] 2FA por SMS ou e-mail
- [ ] Compartilhamento de arquivo com link temporário
- [ ] Notificações quando médico adiciona documento
- [ ] OCR para pesquisa dentro de PDFs
- [ ] Integração com HL7 FHIR para interoperabilidade
