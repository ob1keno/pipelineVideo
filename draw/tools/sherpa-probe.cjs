const p = process.argv[2];
try {
  const m = require(p);
  const keys = Object.keys(m).sort();
  console.log('LOADED, exports:', keys.length);
  console.log('has OfflineTts:', typeof m.OfflineTts);
  console.log('has OfflineRecognizer:', typeof m.OfflineRecognizer);
  console.log('sample:', keys.slice(0, 25).join(', '));
} catch (e) {
  console.log('LOAD FAILED:', e.message.split('\n')[0]);
}
