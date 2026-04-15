const express = require('express');
require('dotenv').config();
const path = require('path');
const fs = require('fs');
const multer = require('multer');
const session = require('express-session');

const app = express();
const PORT = process.env.PORT || 3000;

// Middleware
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(session({
  secret: process.env.SESSION_SECRET || 'blackie-drops-secret-key',
  resave: true, // Force session to be saved back to the session store
  saveUninitialized: false, // Don't create session until something is stored
  cookie: { 
    secure: false, // Set to true if using HTTPS
    maxAge: null, // Session cookie (expires when browser closed)
    httpOnly: true,
    sameSite: 'lax'
  }
}));

// Ensure directories exist
const uploadDir = path.join(__dirname, 'uploads');
const dataDir = path.join(__dirname, 'data');
if (!fs.existsSync(uploadDir)) fs.mkdirSync(uploadDir);
if (!fs.existsSync(dataDir)) fs.mkdirSync(dataDir);
if (!fs.existsSync(path.join(dataDir, 'db.json'))) {
  fs.writeFileSync(path.join(dataDir, 'db.json'), JSON.stringify({ drops: {}, logs: [] }, null, 2));
}

// Multer Storage Configuration
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, 'uploads/');
  },
  filename: (req, file, cb) => {
    cb(null, Date.now() + '-' + file.originalname.replace(/\s+/g, '_'));
  }
});

const upload = multer({ 
  storage: storage,
  limits: { fileSize: 50 * 1024 * 1024 } // 50MB limit
});

// Database Helper
const DB_PATH = path.join(__dirname, 'data', 'db.json');
const getDB = () => JSON.parse(fs.readFileSync(DB_PATH, 'utf8'));
const saveDB = (data) => fs.writeFileSync(DB_PATH, JSON.stringify(data, null, 2));

const logEvent = (message, type = 'INFO') => {
  const db = getDB();
  if (!db.logs) db.logs = [];
  db.logs.unshift({
    type,
    message,
    timestamp: new Date().toISOString()
  });
  // Keep only last 50 logs
  if (db.logs.length > 50) db.logs = db.logs.slice(0, 50);
  saveDB(db);
};

// Auth Middleware
const isAdmin = (req, res, next) => {
  if (req.session.isAdmin) return next();
  console.log('Unauthorized access attempt to:', req.path);
  res.status(401).json({ error: 'Unauthorized - please log in as admin again.' });
};

// API Routes

// Admin Login
app.post('/api/admin/login', (req, res) => {
  const { email, password } = req.body;
  const adminEmail = process.env.ADMIN_EMAIL || 'admin@blackiedrops.com';
  const adminPassword = process.env.ADMIN_PASSWORD || 'admin123';

  if (email === adminEmail && password === adminPassword) {
    req.session.isAdmin = true;
    logEvent('Admin logged in', 'AUTH');
    req.session.save((err) => {
      if (err) return res.status(500).json({ success: false, message: 'Session save failed' });
      res.json({ success: true });
    });
  } else {
    res.status(401).json({ success: false, message: 'Invalid credentials' });
  }
});

// Check Admin Session
app.get('/api/admin/check-session', (req, res) => {
  if (req.session.isAdmin) {
    res.json({ success: true });
  } else {
    res.json({ success: false });
  }
});

// Admin Logout
app.post('/api/admin/logout', (req, res) => {
  req.session.destroy();
  res.json({ success: true });
});

// Get all drops
app.get('/api/drops', (req, res) => {
  const db = getDB();
  res.json(db.drops);
});

// Get specific drop
app.get('/api/drops/:code', (req, res) => {
  const db = getDB();
  const drop = db.drops[req.params.code];
  if (drop) {
    res.json(drop);
  } else {
    res.status(404).json({ error: 'Drop not found' });
  }
});

// Create new drop
app.post('/api/drops', isAdmin, upload.single('backgroundImage'), (req, res) => {
  const { code, title, coverImage } = req.body;
  console.log('Creating drop:', { code, title, body: req.body, file: req.file });
  const db = getDB();
  if (!code) return res.status(400).json({ error: 'Code is required' });
  if (db.drops[code]) {
    return res.status(400).json({ error: 'Drop code already exists' });
  }
  
  const bgFile = req.file;
  
  db.drops[code] = {
    title: title || `New Drop - ${code}`,
    coverImage: coverImage || "url('https://images.unsplash.com/photo-1550684848-fac1c5b4e853?q=80&w=2070&auto=format&fit=crop')",
    backgroundImage: bgFile ? `/uploads/${bgFile.filename}` : null,
    songs: []
  };
  saveDB(db);
  logEvent(`Created new Drop: ${title || code} (${code})`, 'CREATE');
  res.json({ success: true, drop: db.drops[code] });
});

// Delete drop
app.delete('/api/drops/:code', isAdmin, (req, res) => {
  const { code } = req.params;
  console.log('Deleting drop:', code);
  const db = getDB();
  
  if (!db.drops[code]) return res.status(404).json({ error: 'Drop not found' });

  // Delete associated song files
  db.drops[code].songs.forEach(song => {
    if (song.audioUrl.startsWith('/uploads/')) {
      const filePath = path.join(__dirname, song.audioUrl);
      if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
    }
    if (song.coverArt && song.coverArt.startsWith('/uploads/')) {
      const filePath = path.join(__dirname, song.coverArt);
      if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
    }
  });

  // Delete background image if it exists
  if (db.drops[code].backgroundImage && db.drops[code].backgroundImage.startsWith('/uploads/')) {
    const filePath = path.join(__dirname, db.drops[code].backgroundImage);
    if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
  }

  delete db.drops[code];
  saveDB(db);
  logEvent(`Deleted Drop: ${code}`, 'DELETE');
  res.json({ success: true });
});

// Update drop
app.put('/api/drops/:code', isAdmin, upload.single('backgroundImage'), (req, res) => {
  const { code } = req.params;
  const { title } = req.body;
  const db = getDB();
  
  if (!db.drops[code]) return res.status(404).json({ error: 'Drop not found' });

  if (title) db.drops[code].title = title;
  
  if (req.file) {
    // Delete old background if it exists
    if (db.drops[code].backgroundImage && db.drops[code].backgroundImage.startsWith('/uploads/')) {
      const oldPath = path.join(__dirname, db.drops[code].backgroundImage);
      if (fs.existsSync(oldPath)) fs.unlinkSync(oldPath);
    }
    db.drops[code].backgroundImage = `/uploads/${req.file.filename}`;
  }

  saveDB(db);
  res.json({ success: true, drop: db.drops[code] });
});

// Upload song to drop
app.post('/api/drops/:code/songs', isAdmin, upload.fields([
  { name: 'audioFile', maxCount: 1 },
  { name: 'coverImage', maxCount: 1 }
]), (req, res) => {
  const { code } = req.params;
  const { title, artist } = req.body;
  const db = getDB();
  
  if (!db.drops[code]) return res.status(404).json({ error: 'Drop not found' });

  const audioFile = req.files['audioFile'] ? req.files['audioFile'][0] : null;
  const coverFile = req.files['coverImage'] ? req.files['coverImage'][0] : null;

  if (!audioFile) return res.status(400).json({ error: 'Audio file required' });

  const newSong = {
    id: Date.now().toString(),
    title: title,
    artist: artist,
    coverArt: coverFile ? `/uploads/${coverFile.filename}` : db.drops[code].coverImage.replace("url('", "").replace("')", ""),
    audioUrl: `/uploads/${audioFile.filename}`,
    previewUrl: `/uploads/${audioFile.filename}`,
    plays: 0
  };

  db.drops[code].songs.push(newSong);
  saveDB(db);
  logEvent(`Uploaded track "${title}" to drop "${code}"`, 'UPLOAD');
  res.json({ success: true, song: newSong });
});

// Delete song from drop
app.delete('/api/drops/:code/songs/:id', isAdmin, (req, res) => {
  const { code, id } = req.params;
  const db = getDB();
  
  if (!db.drops[code]) return res.status(404).json({ error: 'Drop not found' });

  const songIndex = db.drops[code].songs.findIndex(s => s.id === id);
  if (songIndex === -1) return res.status(404).json({ error: 'Song not found' });

  // Optional: Delete physical files
  const song = db.drops[code].songs[songIndex];
  if (song.audioUrl.startsWith('/uploads/')) {
    const filePath = path.join(__dirname, song.audioUrl);
    if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
  }

  db.drops[code].songs.splice(songIndex, 1);
  saveDB(db);
  res.json({ success: true });
});

// Increment song play count
app.post('/api/songs/:id/play', (req, res) => {
  const { id } = req.params;
  const db = getDB();
  let found = false;
  
  Object.keys(db.drops).forEach(code => {
    const song = db.drops[code].songs.find(s => s.id === id);
    if (song) {
      song.plays = (song.plays || 0) + 1;
      found = true;
    }
  });

  if (found) {
    saveDB(db);
    res.json({ success: true });
  } else {
    res.status(404).json({ error: 'Song not found' });
  }
});

// Admin: Export Data
app.get('/api/admin/export', isAdmin, (req, res) => {
  const db = getDB();
  res.setHeader('Content-disposition', 'attachment; filename=blackie_drops_db.json');
  res.setHeader('Content-type', 'application/json');
  res.send(JSON.stringify(db, null, 2));
});

// Admin: Stats
app.get('/api/admin/stats', isAdmin, (req, res) => {
  const uploadsDir = path.join(__dirname, 'uploads');
  let totalSize = 0;
  
  if (fs.existsSync(uploadsDir)) {
    const files = fs.readdirSync(uploadsDir);
    files.forEach(file => {
      const stats = fs.statSync(path.join(uploadsDir, file));
      totalSize += stats.size;
    });
  }

  res.json({
    storageUsedMB: (totalSize / (1024 * 1024)).toFixed(2)
  });
});

// Admin: Analytics Summary
app.get('/api/admin/analytics', isAdmin, (req, res) => {
  const db = getDB();
  const summary = {
    totalDrops: Object.keys(db.drops).length,
    totalSongs: 0,
    totalPlays: 0,
    drops: []
  };

  Object.keys(db.drops).forEach(code => {
    const drop = db.drops[code];
    const dropPlays = drop.songs.reduce((sum, s) => sum + (s.plays || 0), 0);
    summary.totalSongs += drop.songs.length;
    summary.totalPlays += dropPlays;
    summary.drops.push({
      code,
      title: drop.title,
      songCount: drop.songs.length,
      plays: dropPlays
    });
  });

  res.json(summary);
});

// Admin: Access Logs (Recent Activity)
app.get('/api/admin/logs', isAdmin, (req, res) => {
  const db = getDB();
  res.json(db.logs || []);
});

// Static Files
app.use(express.static(path.join(__dirname, 'public')));
app.use('/uploads', express.static(path.join(__dirname, 'uploads')));

// Catch-all route to serve the main index.html for any path
app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

app.listen(PORT, () => {
  console.log(`Server is running on http://localhost:${PORT}`);
});
