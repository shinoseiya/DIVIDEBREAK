const prefix = 'divide-break.';
export function read(name, fallback) {
  try { return JSON.parse(localStorage.getItem(prefix+name)) ?? fallback; }
  catch { return fallback; }
}
export function write(name, value) {
  try { localStorage.setItem(prefix+name, JSON.stringify(value)); return true; }
  catch { return false; }
}
export const empty = () => ({ seen:0, correct:0, wrong:0, timeout:0, samples:0, total:0, latest:null, fastest:null, last:null });
export class Learning {
  data = read('learning', {});
  get(d,q) { return this.data[d+'/'+q] ?? empty(); }
  record(enemy, event, time) {
    const {d,q}=enemy;
    const row = this.data[d+'/'+q] ??= empty();
    row[event]++;
    if (event==='seen') row.last = Date.now();
    if (time !== undefined) {
      row.samples++;
      row.total += time;
      row.latest = time;
      row.fastest = row.fastest === null ? time : Math.min(row.fastest,time);
    }
    return write('learning',this.data);
  }
}
export function accuracy(row) {
  const attempts=row.correct+row.wrong;
  return attempts ? Math.round(100*row.correct/attempts)+'%' : '—';
}
export function average(row) { return row.samples ? (row.total/row.samples).toFixed(2)+' 秒' : '—'; }
