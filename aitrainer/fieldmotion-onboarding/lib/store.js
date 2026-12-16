import fs from 'node:fs';
import path from 'node:path';

/**
 * Tiny JSON-file store. Enough for a single-process onboarding proxy.
 * Records are kept newest first.
 */
export class Store {
  constructor(file) {
    this.file = file;
    fs.mkdirSync(path.dirname(file), { recursive: true });
    if (!fs.existsSync(file)) this._write([]);
  }

  _read() {
    try {
      const raw = fs.readFileSync(this.file, 'utf8');
      const data = JSON.parse(raw || '[]');
      return Array.isArray(data) ? data : [];
    } catch {
      return [];
    }
  }

  _write(records) {
    const tmp = `${this.file}.${process.pid}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(records, null, 2), 'utf8');
    fs.renameSync(tmp, this.file);
  }

  add(record) {
    const records = this._read();
    records.unshift(record);
    this._write(records);
    return record;
  }

  all() {
    return this._read();
  }
}
