export const profiles = [
  { name: "Low", fps: 15, width: 320, count: 6, layers: 1 },
  { name: "Medium", fps: 20, width: 480, count: 20, layers: 2 },
  { name: "High", fps: 30, width: 720, count: 44, layers: 3 },
];
export class Adaptive {
  mean = 16.7;
  elapsed = 0;
  level: number;
  constructor(level = 1) {
    this.level = level;
  }
  observe(ms: number) {
    this.mean += 0.055 * (Math.min(ms, 120) - this.mean);
    this.elapsed += ms;
    if (this.elapsed > 3000 && this.mean > 22 && this.level > 0) {
      this.level--;
      this.elapsed = 0;
    } else if (this.elapsed > 12000 && this.mean < 17.9 && this.level < 2) {
      this.level++;
      this.elapsed = 0;
    } else if (this.mean >= 18 && this.mean <= 22)
      this.elapsed = Math.min(this.elapsed, 2000);
    return this.level;
  }
}
