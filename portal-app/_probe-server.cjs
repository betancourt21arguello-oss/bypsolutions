const http = require('http');
const fs = require('fs');
const path = require('path');
const ROOT = 'd:/crm byp solutions/portal-app';
const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript' };
http
  .createServer((req, res) => {
    const url = decodeURIComponent(req.url.split('?')[0]);
    const rel = url === '/' ? '/probe-layout.html' : url;
    const file = path.join(ROOT, rel);
    fs.readFile(file, (err, data) => {
      if (err) {
        res.writeHead(404);
        return res.end('not found');
      }
      res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream' });
      res.end(data);
    });
  })
  .listen(8899, '127.0.0.1', () => console.log('probe server on http://127.0.0.1:8899/'));
