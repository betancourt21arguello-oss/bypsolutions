const m = require('exif-js');
console.log('type:', typeof m);
console.log('keys:', Object.keys(m));
console.log('has readFromBinaryFile:', typeof m.readFromBinaryFile);
console.log('has default:', typeof m.default);
if (m.default) {
  console.log('default keys:', Object.keys(m.default));
  console.log('default has readFromBinaryFile:', typeof m.default.readFromBinaryFile);
}