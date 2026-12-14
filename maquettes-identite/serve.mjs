// Petit serveur de fichiers pour regarder les aperçus (localhost seulement).
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { join, extname, normalize } from 'node:path';
const racine = process.argv[2]; const port = Number(process.argv[3] ?? 4599);
const TYPES = { '.html': 'text/html; charset=utf-8', '.webp': 'image/webp', '.css': 'text/css', '.png': 'image/png' };
createServer(async (req, res) => {
  const chemin = normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname)).replace(/^[\\/]+/, '');
  try { const corps = await readFile(join(racine, chemin)); res.writeHead(200, { 'Content-Type': TYPES[extname(chemin)] ?? 'application/octet-stream' }); res.end(corps); }
  catch { res.writeHead(404); res.end('absent'); }
}).listen(port, '127.0.0.1', () => console.log(`http://127.0.0.1:${port}/`));
