export const colors = ['', '', '#ff6577','#61aaff','#68e6a0','#f8dd66','#ff9c59','#ff78bd','#b496ff','#55ebdb'];
export const modes = {
  easy: { label:'初級', speed:25, max:4, gap:96 },
  normal: { label:'中級', speed:43, max:4, gap:90 },
  hard: { label:'上級', speed:67, max:3, gap:83 }
};
export const rules = { entryMargin:12, entrySpeed:120, line:440, spawn:454, lane:109, width:360, height:470, bulletSpeed:2900, penalty:0.5, levelEvery:8, lives:3 };
export const choices = Array.from({length:9}, (_,i)=>i+1);
export const divisors = choices.slice(1);
export function multiplier(combo) {
  if (combo >= 20) return 3;
  if (combo >= 10) return 2;
  return combo >= 5 ? 1.5 : 1;
}
