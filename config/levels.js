// config/levels.js — 24 个主题命题关（≥20，红线 14）。
// 难度曲线：1-4 关 1 个风格键、5-12 关 2 个、13-24 关 3 个；达标线 58 → 84 线性递增，
// 每 5 关一个里程碑（额外宝石），结尾 4 关阈值持平，避免断崖。
// 主题/评分均为本作原创设计（参考源码为纯自由换装，无评分与关卡）。

export const TAGS = ["floral", "vintage", "pastel", "sporty", "glam", "boho",
  "minimal", "retro", "romantic", "street", "evening", "coastal"];

export const TAG_LABELS = {
  floral: { en: "Floral", zh: "花卉" },
  vintage: { en: "Vintage", zh: "复古" },
  pastel: { en: "Pastel", zh: "柔彩" },
  sporty: { en: "Sporty", zh: "运动" },
  glam: { en: "Glam", zh: "华丽" },
  boho: { en: "Boho", zh: "波西米亚" },
  minimal: { en: "Minimal", zh: "极简" },
  retro: { en: "Retro", zh: "怀旧" },
  romantic: { en: "Romantic", zh: "浪漫" },
  street: { en: "Street", zh: "街头" },
  evening: { en: "Evening", zh: "晚宴" },
  coastal: { en: "Coastal", zh: "海滨" }
};

const THEMES = [
  { en: "First Impression", zh: "初见", tags: ["pastel", "romantic"] },
  { en: "Sunday Brunch", zh: "周日早午餐", tags: ["floral", "pastel"] },
  { en: "City Errands", zh: "城市漫步", tags: ["street", "minimal"] },
  { en: "Garden Party", zh: "花园派对", tags: ["floral", "romantic"] },
  { en: "Vintage Record", zh: "老唱片", tags: ["vintage", "retro"] },
  { en: "Beach Sunset", zh: "海边日落", tags: ["coastal", "boho"] },
  { en: "Studio Rehearsal", zh: "排练室", tags: ["sporty", "minimal"] },
  { en: "Coffee Date", zh: "咖啡约会", tags: ["romantic", "minimal"] },
  { en: "Neon Arcade", zh: "霓虹电玩", tags: ["street", "retro"] },
  { en: "Spring Editorial", zh: "春日大片", tags: ["floral", "pastel", "romantic"] },
  { en: "Gallery Opening", zh: "画展开幕", tags: ["minimal", "glam"] },
  { en: "Old Hollywood", zh: "旧日好莱坞", tags: ["vintage", "glam"] },
  { en: "Summer Festival", zh: "夏日音乐节", tags: ["boho", "coastal", "floral"] },
  { en: "Midnight Gala", zh: "午夜舞会", tags: ["evening", "glam", "romantic"] },
  { en: "Campus Throwback", zh: "校园回忆", tags: ["retro", "sporty", "street"] },
  { en: "Rose Atelier", zh: "玫瑰工坊", tags: ["floral", "romantic", "vintage"] },
  { en: "Coastal Editorial", zh: "海岸大片", tags: ["coastal", "minimal", "pastel"] },
  { en: "Metro Rush", zh: "都市快节奏", tags: ["street", "sporty", "minimal"] },
  { en: "Velvet Premiere", zh: "天鹅绒首映", tags: ["evening", "glam", "vintage"] },
  { en: "Boho Bazaar", zh: "波西米亚集市", tags: ["boho", "retro", "floral"] },
  { en: "Final Runway", zh: "终场走秀", tags: ["glam", "evening", "minimal"] },
  { en: "Encore Look", zh: "返场造型", tags: ["romantic", "pastel", "glam"] },
  { en: "Cover Story", zh: "封面故事", tags: ["editorial", "glam", "street"] },
  { en: "Signature Style", zh: "签名风格", tags: ["floral", "vintage", "coastal"] }
];

/** 难度递增规则：键数按段位取、达标线 58 起每关 +1.1（84 封顶）、奖励 12 起每关 +1 */
function levelAt(i) {
  const k = i - 1;
  const theme = THEMES[k];
  const keyCount = i <= 4 ? 1 : i <= 12 ? 2 : 3;
  const tags = theme.tags.filter((x) => TAGS.includes(x)).slice(0, keyCount);
  while (tags.length < keyCount) tags.push(TAGS[(k * 5 + tags.length) % TAGS.length]);
  return {
    id: i,
    name: { en: theme.en, zh: theme.zh },
    tags,
    threshold: Math.min(84, Math.round(58 + k * 1.1)),
    reward: 12 + k,
    hueShift: (k % 6) * 9 - 18,
    milestone: i % 5 === 0,
    boss: i % 5 === 0
  };
}

export const LEVELS = Array.from({ length: 24 }, (_, k) => levelAt(k + 1));
export const LEVEL_COUNT = LEVELS.length;
