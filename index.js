const express = require('express');
const cors = require('cors');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');

const app = express();
const PORT = 3000;
const SECRET = 'chave_super_secreta_do_mestre_123'; // altere para algo mais seguro em produção

app.use(cors());
app.use(express.json());
app.use('/uploads', express.static(path.join(__dirname, 'uploads')));

// Pasta upload (igual antes)
const pastaUploads = path.join(__dirname, 'uploads');
const pastaCapas = path.join(pastaUploads, 'capas');
const pastaPDFs = path.join(pastaUploads, 'pdfs');
[pastaUploads, pastaCapas, pastaPDFs].forEach(dir => {
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
});

// Função para ler/escrever usuários
const caminhoUsuarios = path.join(__dirname, 'usuarios.json');
function lerUsuarios() {
  if (!fs.existsSync(caminhoUsuarios)) return [];
  const json = fs.readFileSync(caminhoUsuarios);
  return JSON.parse(json);
}
function salvarUsuarios(usuarios) {
  fs.writeFileSync(caminhoUsuarios, JSON.stringify(usuarios, null, 2));
}

// Middleware para validar token JWT e usuário aprovado
function autenticar(req, res, next) {
  const authHeader = req.headers['authorization'];
  if (!authHeader) return res.status(401).json({ error: 'Token não fornecido' });
  
  const token = authHeader.split(' ')[1];
  if (!token) return res.status(401).json({ error: 'Token inválido' });

  try {
    const payload = jwt.verify(token, SECRET);
    const usuarios = lerUsuarios();
    const usuario = usuarios.find(u => u.username === payload.username);
    if (!usuario) return res.status(401).json({ error: 'Usuário não existe' });
    if (!usuario.aprovado) return res.status(403).json({ error: 'Usuário não aprovado' });

    req.usuario = usuario; // passa usuário adiante
    next();
  } catch (err) {
    return res.status(401).json({ error: 'Token inválido ou expirado' });
  }
}

// Middleware para checar admin
function verificarAdmin(req, res, next) {
  if (!req.usuario.admin) return res.status(403).json({ error: 'Acesso negado: admin apenas' });
  next();
}

// Registro de usuário (aprovado: false por padrão)
app.post('/register', async (req, res) => {
  const { username, password } = req.body;
  if (!username || !password)
    return res.status(400).json({ error: 'Username e password obrigatórios' });

  const usuarios = lerUsuarios();
  if (usuarios.find(u => u.username === username))
    return res.status(400).json({ error: 'Username já existe' });

  const hash = await bcrypt.hash(password, 10);

  const novoUsuario = {
    username,
    password: hash,
    aprovado: false,
    admin: false
  };
  usuarios.push(novoUsuario);
  salvarUsuarios(usuarios);
  res.json({ message: 'Usuário criado. Aguarde aprovação do administrador.' });
});

// Login
app.post('/login', async (req, res) => {
  const { username, password } = req.body;
  const usuarios = lerUsuarios();
  const usuario = usuarios.find(u => u.username === username);
  if (!usuario)
    return res.status(400).json({ error: 'Usuário ou senha incorretos' });

  const senhaValida = await bcrypt.compare(password, usuario.password);
  if (!senhaValida)
    return res.status(400).json({ error: 'Usuário ou senha incorretos' });

  if (!usuario.aprovado)
    return res.status(403).json({ error: 'Usuário ainda não aprovado' });

  const token = jwt.sign({ username: usuario.username }, SECRET, { expiresIn: '12h' });
  res.json({ token, admin: usuario.admin });
});

// Listar usuários pendentes (só admin)
app.get('/usuarios-pendentes', autenticar, verificarAdmin, (req, res) => {
  const usuarios = lerUsuarios();
  const pendentes = usuarios.filter(u => !u.aprovado).map(u => ({ username: u.username }));
  res.json(pendentes);
});

// Aprovar usuário (só admin)
app.post('/aprovar-usuario', autenticar, verificarAdmin, (req, res) => {
  const { username } = req.body;
  if (!username) return res.status(400).json({ error: 'Username obrigatório' });

  const usuarios = lerUsuarios();
  const usuario = usuarios.find(u => u.username === username);
  if (!usuario) return res.status(404).json({ error: 'Usuário não encontrado' });
  if (usuario.aprovado) return res.status(400).json({ error: 'Usuário já aprovado' });

  usuario.aprovado = true;
  salvarUsuarios(usuarios);
  res.json({ message: `Usuário ${username} aprovado.` });
});

// Rota para validar token e retornar dados do usuário logado
app.get('/profile', autenticar, (req, res) => {
  res.json({
    username: req.usuario.username,
    admin: req.usuario.admin,
    aprovado: req.usuario.aprovado,
  });
});

// Configuração multer para upload (igual antes)
const storage = multer.diskStorage({
  destination: function (req, file, cb) {
    if (file.fieldname === 'capa') {
      cb(null, pastaCapas);
    } else if (file.fieldname === 'arquivo') {
      cb(null, pastaPDFs);
    }
  },
  filename: function (req, file, cb) {
    const nome = `${Date.now()}-${file.originalname}`;
    cb(null, nome);
  }
});
const upload = multer({ storage: storage });

// Upload protegido (só usuários aprovados e autenticados)
app.post('/upload', autenticar, upload.fields([
  { name: 'capa', maxCount: 1 },
  { name: 'arquivo', maxCount: 1 }
]), (req, res) => {
  try {
    const capa = req.files['capa']?.[0];
    const arquivo = req.files['arquivo']?.[0];

    if (!arquivo) {
      return res.status(400).json({ error: 'Arquivo PDF é obrigatório.' });
    }

    res.json({
      capaPath: capa ? `/uploads/capas/${capa.filename}` : null,
      arquivoPath: `/uploads/pdfs/${arquivo.filename}`
    });
  } catch (err) {
    console.error('Erro no upload:', err);
    res.status(500).json({ error: 'Erro interno no servidor' });
  }
});

app.listen(PORT, () => {
  console.log(`Servidor rodando em http://localhost:${PORT}`);
});
