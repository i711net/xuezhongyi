/* ============================================================
   学中医 · 智能助手（本地检索 + 辨证打分，无需联网、无需大模型）
   功能：① 症状 → 可能证型 / 治法 / 方药   ② 病证查询
        ③ 方剂查询（组成、功用、主治、所用证型）  ④ 中药查询（性味归经、功效、含此药的方剂）
   数据：直接读取本站已有的 SUBJECTS / FORMULAS / LINZHENG_ENTRIES /
        BEIYAO_ENTRIES / BEIYAO_FORMULA_EXTRA，内容更新后自动生效。
   用法：在 index.html 的 </body> 前加一行 <script src="ai-assistant.js"></script>
   ============================================================ */
(function (root) {
'use strict';

/* ---------------- 工具 ---------------- */
// 页面里用 const 声明的数据不挂在 window 上，用 Function 在全局作用域里取
const G = n => { try { return new Function('return typeof ' + n + ' !== "undefined" ? ' + n + ' : undefined')() || root[n]; } catch (e) { return root[n]; } };
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const half = s => String(s || '').replace(/[！-～]/g, c => String.fromCharCode(c.charCodeAt(0) - 0xfee0)).replace(/　/g, ' ');
const NUMHEAD = /^\s*(第[一二三四五六七八九十百]+[章节]\s*|[一二三四五六七八九十百]+[、.．]\s*|\d+[、.．]\s*|[（(][一二三四五六七八九十\d]+[）)]\s*)/;
const baseName = s => half(s).replace(/[（(][^）)]*[）)]/g, '').replace(/\s+/g, '').trim();
const norm = s => baseName(s).replace(/[·・\-—_]/g, '');
function bigrams(s) { const b = new Set(); for (let i = 0; i < s.length - 1; i++) b.add(s.substr(i, 2)); if (s.length === 1) b.add(s); return b; }
function dice(A, B) { if (!A.size || !B.size) return 0; let n = 0; for (const x of A) if (B.has(x)) n++; return 2 * n / (A.size + B.size); }
const SPLIT = /[，,、；;。．.！!？?\s\/]+|(?:^|[^不])或(?=.)/;
function splitPhr(t) { return half(t).split(/[，,、；;。．！!？?\n]+/).map(x => x.trim()).filter(Boolean); }

/* ---------------- 俗语 ↔ 教材术语（同一组互为同义） ---------------- */
const SYN_GROUPS = [
 ['发热','发烧','身热','体温高'],['高热','高烧','壮热'],['低热','低烧'],['恶寒','怕冷','畏寒','怕凉'],['恶风','怕风'],
 ['四肢不温','手脚冰凉','手脚冷','手足不温','手足冰凉','四肢冰冷','手脚凉','肢冷','手足厥冷'],
 ['自汗','爱出汗','容易出汗','动则汗出','出汗多','多汗','汗多'],['盗汗','夜间出汗','晚上出汗','睡觉出汗','夜里出汗','睡着出汗'],
 ['无汗','不出汗','没有汗','没汗'],['失眠','不寐','睡不着','入睡困难','睡眠差','睡不好'],['多梦','做梦多','梦多'],
 ['头晕','头昏','眩晕','头晕眼花','头晕目眩','头晕脑胀'],['头痛','头疼'],['身痛','身上痛','浑身痛','全身酸痛','身体酸痛'],
 ['泄泻','腹泻','拉肚子','拉稀','大便稀','便溏','大便溏薄','稀便'],['便秘','大便干','大便干结','大便秘结','解不出大便','排便困难','大便难'],
 ['纳呆','食欲不振','不想吃饭','没胃口','胃口差','纳差','食少','不思饮食','纳少'],['恶心','想吐','泛恶','欲呕'],['呕吐','吐了'],
 ['口干','嘴干','口燥'],['口渴','想喝水','渴'],['口不渴','不渴','不想喝水'],['口苦','嘴苦','嘴里苦','口中苦'],['口淡','嘴里没味'],
 ['乏力','没力气','疲倦','倦怠','神疲','累','疲乏','无力'],['气短','喘不上气','气不够用','少气','上气不接下气'],
 ['心悸','心慌','心跳快','心跳'],['胸闷','胸口闷','憋气','胸闷气短'],['胸痛','胸口痛','心口痛'],
 ['胃脘痛','胃痛','胃疼','胃脘疼痛'],['腹痛','肚子痛','肚子疼','腹疼'],['腹胀','肚子胀','胀气','脘腹胀满'],['脘痞','胃胀','心下痞'],
 ['腰膝酸软','腰酸','腰酸软','腰腿酸软','腰腿无力'],['腰痛','腰疼'],['耳鸣','耳朵响','耳朵嗡嗡'],['咳嗽','咳','老咳'],
 ['痰多','痰很多'],['痰黄','黄痰','痰黄稠','痰黄质稠'],['痰白','白痰','痰白清稀','痰稀色白'],['痰少','少痰','没什么痰'],['干咳','干咳无痰'],
 ['咽痛','喉咙痛','嗓子痛','咽喉肿痛','嗓子疼','咽喉疼痛'],['咽干','嗓子干','喉咙干'],['鼻塞','鼻子不通','鼻子堵','鼻子不通气'],
 ['流清涕','流清鼻涕','清鼻涕','清涕'],['流浊涕','黄鼻涕','流黄涕','浊涕'],['喷嚏','打喷嚏'],
 ['尿频','小便频数','尿多','小便多','小便频'],['尿急','小便急'],['尿痛','小便涩痛','小便疼','排尿痛','小便刺痛'],
 ['小便黄','尿黄','小便短赤','小便短黄','小便黄赤'],['小便清长','尿清','小便清'],['水肿','浮肿','肿胀'],
 ['月经量少','经量少','月经少'],['月经量多','经量多','月经多'],['痛经','经行腹痛','来月经肚子痛','月经痛'],
 ['月经先期','月经提前','经期提前'],['月经后期','月经推迟','经期延后','经期错后'],['带下量多','白带多','带下多'],
 ['烦躁','心烦','烦躁易怒','易怒','脾气大','急躁','急躁易怒'],['抑郁','情绪低落','情志抑郁','闷闷不乐','精神抑郁'],
 ['健忘','记忆力差','记性差'],['面色苍白','脸色白','面色㿠白','脸色苍白','面色白'],['面色萎黄','脸色黄','面色黄'],
 ['面赤','面红','脸红'],['目赤','眼睛红'],['五心烦热','手足心热','手心脚心热','手心热'],['潮热','午后发热','下午发热','午后潮热'],
 ['胁痛','两胁疼痛','胁肋胀痛','肋骨痛','胁肋疼痛','两胁胀痛'],['嗳气','打饱嗝'],['呃逆','打嗝'],['吞酸','反酸','泛酸','烧心'],
 ['关节疼痛','关节痛','关节疼'],['麻木','发麻','手麻'],['瘙痒','痒','皮肤痒'],['咯血','咳血','痰中带血'],['便血','大便出血','大便带血'],
 ['尿血','小便带血'],['鼻衄','鼻出血','流鼻血'],['遗精','梦遗'],['阳痿','勃起困难'],['消瘦','体重下降','变瘦'],
 ['多饮','喝水多'],['消谷善饥','吃得多','容易饿','多食'],['神昏','昏迷','意识不清'],['抽搐','抽筋','四肢抽搐'],
 ['半身不遂','偏瘫'],['口眼㖞斜','口眼歪斜','嘴歪'],['喘息','气喘','喘','哮喘'],['舌红','舌头红'],['舌淡','舌头淡'],
 ['畏光','怕光'],['视物模糊','看不清','视力模糊'],['眼干','眼睛干','目涩','两目干涩'],['眼痒','眼睛痒','目痒'],
 ['耳聋','听力下降','听不清'],['五更泄泻','黎明前腹泻','五更泄','天亮前拉肚子','早上拉肚子','早上五点拉','清晨腹泻','黎明泄泻','黎明前','黎明之前'],['胃脘隐痛','胃痛隐隐','胃脘隐隐作痛','胃隐痛','胃隐隐作痛'],['腹部冷痛','肚子冷痛','小腹冷痛'],['喜温喜按','喜暖喜按','捂着舒服'],['拒按','按着更痛'],
];
const SYN_IDX = [];
SYN_GROUPS.forEach(g => g.forEach(w => SYN_IDX.push([w, g])));
SYN_IDX.sort((a, b) => b[0].length - a[0].length);
function variants(u) {
  const out = new Set([u]);
  for (const [w, g] of SYN_IDX) {
    if (w.length === 1 ? u !== w : !u.includes(w)) continue;
    for (const o of g) if (o !== w && o.length > 1) out.add(u.split(w).join(o));
    if (out.size > 14) break;
  }
  return [...out].filter(v => v.length > 1);
}

/* ---------------- 舌象 / 脉象 拆解 ---------------- */
function tpFeatures(text) {
  const f = new Set(); const t = half(text);
  const segs = t.split(/[，,、；;。]/);
  for (const s of segs) {
    if (/少苔|苔少|无苔|光剥|剥苔|苔剥|镜面/.test(s)) f.add('苔少');
    let m = s.match(/舌([^苔脉]*)/);
    if (m && !/舌强|舌謇|舌痛|舌疮|舌麻/.test(s)) {
      const x = m[1];
      if (/淡红/.test(x)) f.add('舌淡红'); else if (/淡/.test(x)) f.add('舌淡');
      if (/尖红|边尖红|尖边红/.test(x)) f.add('舌尖红');
      else if (/红|绛/.test(x.replace(/淡红/, ''))) f.add('舌红');
      if (/绛/.test(x)) f.add('舌绛');
      if (/紫|暗|黯|瘀/.test(x)) f.add('舌暗紫');
      if (/胖|齿痕|齿印/.test(x)) f.add('舌胖');
      if (/裂/.test(x)) f.add('舌裂');
      if (/少津|干/.test(x)) f.add('舌干');
    }
    m = s.match(/苔([^脉，,]*)/);
    if (m) { const x = m[1];
      if (/黄/.test(x)) f.add('苔黄'); if (/白/.test(x)) f.add('苔白'); if (/腻/.test(x)) f.add('苔腻');
      if (/厚/.test(x)) f.add('苔厚'); if (/薄/.test(x)) f.add('苔薄'); if (/燥|干|焦/.test(x)) f.add('苔燥');
      if (/滑|润/.test(x)) f.add('苔滑'); }
    m = s.match(/脉([^，,；;。舌苔]*)/);
    if (m) { const x = m[1].replace(/有力/g, '①').replace(/无力/g, '②');
      for (const c of '浮沉迟数滑涩弦紧细弱濡洪缓虚实结代促芤微') if (x.includes(c)) f.add('脉' + c);
      if (x.includes('①')) f.add('脉有力'); if (x.includes('②')) f.add('脉无力'); }
  }
  return f;
}
const TP_OPP = [['舌淡','舌红'],['舌淡','舌绛'],['苔白','苔黄'],['苔少','苔腻'],['苔少','苔厚'],['苔燥','苔滑'],
  ['脉浮','脉沉'],['脉迟','脉数'],['脉有力','脉无力'],['脉实','脉虚'],['脉洪','脉细'],['脉实','脉弱']];
const CONCEPT_OPP = [
  [/无汗|不出汗|没汗/, /自汗|汗出|多汗|盗汗|出汗/],
  [/口不渴|不渴|口淡/, /口渴|渴喜|烦渴|多饮|想喝水/],
  [/便溏|泄泻|腹泻|大便稀|拉肚子|溏/, /便秘|大便干|秘结|便结|大便难/],
  [/小便清长|尿清/, /小便短赤|小便黄|尿黄|小便短黄/],
  [/喜按/, /拒按/],
  [/喜冷饮|喜冷/, /喜热饮|喜温|喜暖/],
];

/* ---------------- 知识库 ---------------- */
const KB = { syn: [], dis: new Map(), fml: new Map(), herb: new Map(), herbIdx: new Map(), sym: [], built: false };

function disKey(n) { return norm(n).replace(/(病证|病)$/,''); }
function addDis(name, info) {
  const n = baseName(name); if (!n) return null;
  const k = disKey(n); let d = KB.dis.get(k);
  if (!d) { d = { name: n, alias: [], dept: '', def: '', patho: '', notes: '', syns: [], srcs: [] }; KB.dis.set(k, d); }
  for (const key of ['dept', 'def', 'patho', 'notes']) if (info[key] && !d[key]) d[key] = info[key];
  if (info.alias) for (const a of info.alias) if (a && !d.alias.includes(a)) d.alias.push(a);
  if (info.src && !d.srcs.some(s => s.label === info.src.label)) d.srcs.push(info.src);
  return d;
}
function addSyn(r) {
  r.syn = baseName(r.syn) || r.syn; if (!r.sym) return;
  const d = addDis(r.dis, { dept: r.dept, src: r.src, alias: r.alias });
  KB.syn.push(r); if (d) d.syns.push(r);
}
function addFml(f) {
  const k = norm(f.name); if (!k) return;
  const old = KB.fml.get(k);
  if (old) { for (const key of ['category', 'source', 'usage', 'func', 'ind', 'compText']) if (!old[key] && f[key]) old[key] = f[key];
    if (!old.comp.length && f.comp.length) old.comp = f.comp;
    if (f.srcs) for (const s of f.srcs) if (!old.srcs.some(x => x.label === s.label)) old.srcs.push(s); return; }
  KB.fml.set(k, Object.assign({ comp: [], srcs: [] }, f));
}

function build() {
  if (KB.built) return KB;
  const SUBJ = G('SUBJECTS') || [], FM = G('FORMULAS') || [], LZ = G('LINZHENG_ENTRIES') || [], BY = G('BEIYAO_ENTRIES') || [], BYX = G('BEIYAO_FORMULA_EXTRA') || [];
  // 1. 临证指南：一病一条
  LZ.forEach((e, i) => {
    const src = { k: 'lz', i, label: '临证指南 · ' + e.name };
    addDis(e.name, { dept: e.department, def: e.definition, patho: e.pathogenesis, notes: e.notes, src });
    (e.types || []).forEach(t => addSyn({ dis: e.name, syn: t.type, sym: t.symptoms, meth: t.treatment, fml: t.formula, herbs: t.herbs, dept: e.department, src }));
  });
  // 2. 各学科讲义中的辨证分型表
  SUBJ.forEach((s, si) => (s.chapters || []).forEach((c, ci) => {
    let h4 = '', lastP = '';
    const src = { k: 'ch', si, ci, label: s.name + ' · ' + c.title };
    (c.lecture || []).forEach(b => {
      if (b.type === 'h4') { h4 = b.text; lastP = ''; return; }
      if (b.type === 'p') { if (!lastP) lastP = b.text; return; }
      if (b.type !== 'table' || !b.headers) return;
      const H = b.headers;
      if (s.id === 'zhongyao' && /药物|药名/.test(H[0])) {           // 中药表
        b.rows.forEach(r => { const n = baseName(r[0]); if (!n) return;
          if (!KB.herb.has(n)) KB.herb.set(n, { name: n, raw: r[0], xw: r[1] || '', gx: r[2] || '', extra: r.slice(3).join('；'), cat: baseName(h4.replace(NUMHEAD, '')), src }); });
        return; }
      if (/^方剂|^方名/.test(H[0]) && H.length >= 3) {                 // 方剂学表
        const iC = H.findIndex(h => /组成/.test(h)), iF = H.findIndex(h => /功用|功效/.test(h)), iZ = H.findIndex(h => /主治/.test(h));
        b.rows.forEach(r => addFml({ name: baseName(r[0]), compText: iC >= 0 ? r[iC] : '', func: iF >= 0 ? r[iF] : '', ind: iZ >= 0 ? r[iZ] : '', category: baseName(h4.replace(NUMHEAD, '')), srcs: [src] }));
        return; }
      const iS = H.findIndex(h => /主症|主要表现|临床表现|症状/.test(h));
      if (iS < 0 || !/证型|证候|病证|分期|分类|病名|阶段|证/.test(H[0])) return;
      const iM = H.findIndex(h => /治法/.test(h)), iP = H.findIndex(h => /代表方|方剂|方药/.test(h));
      const title = h4.replace(NUMHEAD, '');
      const alias = []; const am = title.match(/[（(](?:相当于)?(?:西医)?([^）)]+)[）)]/); if (am) alias.push(am[1].replace(/^西医/, ''));
      b.rows.forEach(r => {
        const chT = baseName(c.title.replace(NUMHEAD, '').replace(/^.*?[·:：]\s*/, ''));
        let dis = (!title || /汇总|小结|概述|总论|附|鉴别|比较/.test(title)) ? chT : (baseName(title) || chT), syn = r[0];
        const parts = String(r[0]).split(/[·・]/);
        if (parts.length > 1) { dis = baseName(parts[0]); syn = parts.slice(1).join('·'); }
        addSyn({ dis, syn, sym: r[iS], meth: iM >= 0 ? r[iM] : '', fml: iP >= 0 ? r[iP] : '', herbs: '', dept: s.name, src, alias });
      });
      const d = KB.dis.get(disKey(baseName(title))); if (d && !d.def && lastP) d.def = lastP;
    });
  }));
  // 3. 方剂大全 + 备要补遗方
  FM.forEach((f, i) => addFml({ name: f.name, category: f.category, source: f.source, comp: f.composition || [], usage: f.usage, func: f.function, ind: f.indication, srcs: [{ k: 'fm', i, label: '方剂大全 · ' + f.name }] }));
  BYX.forEach(f => { if (Array.isArray(f.composition)) addFml({ name: f.name, source: f.source, comp: f.composition, usage: f.usage, func: f.function, ind: f.note || '', category: '临证备要补遗方', srcs: [] }); });
  // 4. 药 → 方 反查
  for (const f of KB.fml.values()) {
    const herbs = f.comp.length ? f.comp.map(x => baseName(x.herb)) : (f.compText ? splitPhr(f.compText).map(baseName) : []);
    f.herbNames = herbs.filter(Boolean);
    for (const h of f.herbNames) { if (!KB.herbIdx.has(h)) KB.herbIdx.set(h, new Set()); KB.herbIdx.get(h).add(f.name); }
  }
  // 5. 症状备要
  BY.forEach((e, i) => KB.sym.push({ name: e.name, cat: e.category, digest: e.digest, i }));
  // 6. 预处理证型
  for (const r of KB.syn) {
    const ph = splitPhr(r.sym);
    r.phr = ph.map(t => ({ t, tp: /舌|苔|脉|指纹/.test(t), bg: bigrams(t) }));
    r.tpf = tpFeatures(r.sym);
    r.key = disKey(r.dis) + '|' + norm(r.syn).replace(/证$/, '');
    r.disN = disKey(r.dis);
  }
  const V = new Set(); SYN_GROUPS.forEach(g => g.forEach(w => { if (w.length > 1) V.add(w); }));
  for (const r of KB.syn) for (const ph of r.phr) if (!ph.tp && ph.t.length >= 2 && ph.t.length <= 4) V.add(ph.t);
  KB.vocab = V;
  KB.built = true; return KB;
}

/* ---------------- 匹配 ---------------- */
function sim0(a, b, bgA, bgB) {
  if (a === b) return 1;
  if (a.length >= 2 && b.includes(a)) return 0.82 + 0.18 * a.length / b.length;
  if (b.length >= 2 && a.includes(b)) return 0.7 + 0.2 * b.length / a.length;
  const d = dice(bgA || bigrams(a), bgB || bigrams(b));
  if (d >= 0.5) return d * 0.9;
  if (a.length >= 3 && b.length >= 3) {          // 字序不同：胃脘隐痛 ≈ 胃痛隐隐
    const A = new Set(a), B = new Set(b); let n = 0; for (const c of A) if (B.has(c)) n++;
    const cd = 2 * n / (A.size + B.size); if (cd >= 0.75) return cd * 0.65;
  }
  return 0;
}
function parseQuery(q) {
  const t = half(q).replace(/(我|患者|病人|病者|有点|有些|比较|经常|总是|老是|一直|最近|感觉|觉得|有时|偶尔|特别|很|非常|还有|并且|而且|伴有?|兼有?)/g, ' ');
  const tp = tpFeatures(t);
  const segs = t.split(/[，,、；;。．！!？?\s\/]+|和|及|与|还/).map(s => s.trim()).filter(s => s.length > 0);
  const out = [], V = KB.vocab || new Set(), segs2 = [];
  for (const s of segs) {           // 「失眠多梦」「心悸健忘」这类连写的拆成两个症状
    let done = false;
    if (s.length >= 4 && s.length <= 9 && !/舌|苔|脉/.test(s))
      for (let i = 2; i <= s.length - 2 && !done; i++) { const a = s.slice(0, i), b = s.slice(i); if (V.has(a) && V.has(b)) { segs2.push(a, b); done = true; } }
    if (!done) segs2.push(s);
  }
  for (const s of segs2) {
    if (/舌|苔|脉/.test(s) && tpFeatures(s).size) continue;   // 舌脉单独处理
    const v = variants(s); if (!v.length) continue;
    out.push({ t: s, vs: v.map(x => ({ x, bg: bigrams(x) })) });
  }
  return { segs: out, tp, raw: t };
}
function conceptHits(text) { const h = []; CONCEPT_OPP.forEach((p, i) => { if (p[0].test(text)) h.push(i * 2); if (p[1].test(text)) h.push(i * 2 + 1); }); return new Set(h); }

function diagnose(query, limit) {
  build(); limit = limit || 8;
  const Q = parseQuery(query);
  if (!Q.segs.length && !Q.tp.size) return { Q, list: [] };
  const N = KB.syn.length;
  // 每个用户症状对每个证型的最佳相似度
  const best = Q.segs.map(u => KB.syn.map(r => {
    let s = 0, p = -1;
    r.phr.forEach((ph, pi) => { if (ph.tp) return; for (const v of u.vs) { const x = sim0(v.x, ph.t, v.bg, ph.bg); if (x > s) { s = x; p = pi; } } });
    if (s < 0.85 && r.disN && u.vs.some(v => v.x === r.disN || (r.disN.includes(v.x) && v.x.length >= r.disN.length - 1 && v.x.length >= 2) || (r.disN.length >= 2 && v.x.includes(r.disN) && v.x.length <= r.disN.length + 1))) return { s: 0.85, p: -1 };  // 症状即病名：拉肚子 → 泄泻
    return s >= 0.45 ? { s, p } : null;
  }));
  const w = best.map(col => { const df = col.filter(x => x && x.s >= 0.6).length; return 1 + Math.log((N + 1) / (df + 1)); });
  const tpw = 1.3, uCon = conceptHits(Q.raw);
  const totalW = w.reduce((a, b) => a + b, 0) + Q.tp.size * tpw;
  const res = KB.syn.map((r, ri) => {
    let mw = 0; const hit = [], phrHit = new Set();
    best.forEach((col, ui) => { const b = col[ri]; if (b) { mw += w[ui] * b.s; if (b.p >= 0) phrHit.add(b.p); hit.push({ u: Q.segs[ui].t, p: b.p >= 0 ? r.phr[b.p].t : '病名：' + r.dis, s: b.s }); } });
    const tpHit = [], tpConf = [];
    for (const f of Q.tp) {
      if (r.tpf.has(f)) { mw += tpw; tpHit.push(f); }
      else for (const [a, b] of TP_OPP) { const o = f === a ? b : f === b ? a : null; if (o && r.tpf.has(o) && !r.tpf.has(f)) { tpConf.push(f + '↔' + o); break; } }
    }
    if (tpHit.length) r.phr.forEach((ph, pi) => { if (ph.tp && [...tpFeatures(ph.t)].some(f => Q.tp.has(f))) phrHit.add(pi); });
    const rCon = conceptHits(r.sym), conf = [...tpConf];
    CONCEPT_OPP.forEach((p, i) => { const a = i * 2, b = a + 1;
      if (uCon.has(a) && !uCon.has(b) && rCon.has(b) && !rCon.has(a)) conf.push(p[0].source.split('|')[0] + '↔' + p[1].source.split('|')[0]);
      if (uCon.has(b) && !uCon.has(a) && rCon.has(a) && !rCon.has(b)) conf.push(p[1].source.split('|')[0] + '↔' + p[0].source.split('|')[0]); });
    if (mw <= 0) return null;
    const uCov = mw / totalW, sCov = phrHit.size / Math.max(1, r.phr.length);
    const score = Math.max(0, uCov * 0.68 + sCov * 0.32 - conf.length * 0.12);
    const miss = r.phr.filter((ph, pi) => !phrHit.has(pi)).map(ph => ph.t);
    return { r, score, uCov, sCov, hit, tpHit, conf, miss };
  }).filter(Boolean).sort((a, b) => b.score - a.score);
  const seen = new Set(), list = [];
  for (const x of res) { if (seen.has(x.r.key)) continue; seen.add(x.r.key); list.push(x); if (list.length >= limit) break; }
  // 追问建议：前几名之间能区分它们的症状
  const ask = []; const top = list.slice(0, 4);
  top.forEach(x => x.miss.forEach(m => { if (!/舌|苔|脉/.test(m) && m.length <= 14 && !ask.includes(m) && !top.every(y => y.r.sym.includes(m))) ask.push(m); }));
  return { Q, list, ask: ask.slice(0, 10) };
}

/* ---------------- 名称检索 ---------------- */
function nameScore(q, name) {
  if (!q || !name) return 0; const a = norm(q), b = norm(name);
  if (a === b) return 1; if (b.startsWith(a)) return 0.9; if (b.includes(a)) return 0.8; if (a.includes(b) && b.length >= 2) return 0.7;
  const d = dice(bigrams(a), bigrams(b)); return d >= 0.5 ? d * 0.75 : 0;
}
function searchNames(q, kinds, limit) {
  build(); limit = limit || 12; const out = [];
  const push = (kind, name, item, s) => { if (s > 0) out.push({ kind, name, item, s }); };
  if (kinds.includes('fml')) for (const f of KB.fml.values()) push('fml', f.name, f, nameScore(q, f.name));
  if (kinds.includes('herb')) { const names = new Set([...KB.herb.keys(), ...KB.herbIdx.keys()]);
    for (const n of names) push('herb', n, KB.herb.get(n) || { name: n }, nameScore(q, n) * (KB.herb.has(n) ? 1 : 0.85)); }
  if (kinds.includes('dis')) for (const d of KB.dis.values()) push('dis', d.name, d, Math.max(nameScore(q, d.name), ...d.alias.map(a => nameScore(q, a) * 0.95)));
  if (kinds.includes('sym')) KB.sym.forEach(e => push('sym', e.name, e, nameScore(q, e.name) * 0.9));
  return out.sort((a, b) => b.s - a.s).slice(0, limit);
}
const FILLER = /(请问|请|帮我|帮忙|麻烦|查一下|查查|查询|查找|查|搜索|搜一下|搜|看看|一下|告诉我|介绍|是什么|是啥|有哪些|有什么|怎么样|怎么治疗?|怎样治疗?|如何治疗?|怎么办|怎么用|如何用|的?功效|的?作用|的?组成|的?主治|的?用法|的?用量|的?性味|的?归经|的?诊断|的?治疗|的?辨证论治|的?辨证|的?方子|的?证型|吗|呢|啊|吧|？|\?|。|！|!)/g;
function intent(q) {
  build(); const raw = half(q).trim(); const core = raw.replace(FILLER, '').replace(/\s+/g, '');
  const wantF = /组成|方子|方剂|汤|散|丸|饮|丹|膏/.test(raw), wantH = /功效|性味|归经|中药|药材/.test(raw), wantD = /怎么治|如何治|治疗|诊断|辨证|证型|病/.test(raw);
  const exact = [];
  const f = KB.fml.get(norm(core)); if (f) exact.push({ kind: 'fml', item: f, pr: wantF ? 3 : 2 });
  const hn = baseName(core); if (KB.herb.has(hn) || KB.herbIdx.has(hn)) exact.push({ kind: 'herb', item: KB.herb.get(hn) || { name: hn }, pr: wantH ? 3 : (KB.herb.has(hn) ? 1.5 : 0.5) });
  const d = KB.dis.get(disKey(core)) || [...KB.dis.values()].find(x => x.alias.some(a => norm(a) === norm(core)));
  if (d) exact.push({ kind: 'dis', item: d, pr: wantD ? 3 : 2.5 });
  const segN = raw.split(/[，,、；;。\s]+/).filter(Boolean).length;
  if (exact.length && segN <= 1) { exact.sort((a, b) => b.pr - a.pr); return { type: exact[0].kind, item: exact[0].item, also: exact.slice(1) }; }
  if (segN >= 2 || /舌|苔|脉/.test(raw)) return { type: 'diag' };
  if (core.length >= 3) for (const fm of KB.fml.values()) if (fm.name.length >= 3 && core.includes(norm(fm.name)) && core.length <= fm.name.length + 3) return { type: 'fml', item: fm };
  return { type: 'mixed', core: core || raw };
}

const API = { build, diagnose, searchNames, intent, tpFeatures, variants, KB };
root.TCM_AI = API;
if (typeof module !== 'undefined' && module.exports) module.exports = API;
if (typeof document === 'undefined') return;

/* ============================================================
   界面
   ============================================================ */
const CSS = `
#ai-btn{display:block;margin:0 16px 10px 16px;padding:9px 10px;background:linear-gradient(135deg,#2f6b5e,#1f4f45);color:#fff;text-align:center;border-radius:8px;cursor:pointer;font-size:13.5px;letter-spacing:1px;box-shadow:0 2px 6px rgba(31,79,69,.25)}
#ai-btn:hover{filter:brightness(1.1)}
#ai-view{display:none;max-width:1100px}
#ai-view h2{color:var(--red);font-size:26px;margin:0 0 6px 0}
.ai-lead{color:var(--ink-soft);font-size:13.5px;margin:0 0 14px 0;line-height:1.8}
.ai-tabs{display:flex;flex-wrap:wrap;gap:6px;margin-bottom:10px}
.ai-tab{padding:6px 14px;border-radius:20px;border:1px solid var(--border);background:var(--bg-panel);cursor:pointer;font-size:13.5px}
.ai-tab.on{background:var(--red);border-color:var(--red);color:#fff}
.ai-ask{display:flex;gap:8px;align-items:stretch}
.ai-ask textarea{flex:1;min-height:52px;max-height:200px;resize:vertical;padding:10px 12px;border:1px solid var(--border);border-radius:10px;font:inherit;font-size:15px;background:#fff;color:var(--ink)}
.ai-ask textarea:focus{outline:2px solid var(--gold-soft);border-color:var(--gold)}
.ai-go{padding:0 22px;border:0;border-radius:10px;background:var(--red);color:#fff;font-size:15px;cursor:pointer;letter-spacing:2px}
.ai-go:hover{background:var(--red-deep)}
.ai-ex{display:flex;flex-wrap:wrap;gap:6px;margin:10px 0 4px}
.ai-ex span{font-size:12.5px;padding:4px 10px;border-radius:14px;background:#f3e9d2;color:var(--ink-soft);cursor:pointer}
.ai-ex span:hover{background:#eaddbb;color:var(--ink)}
.ai-note{font-size:12.5px;color:#8a7d68;margin:8px 0 0;line-height:1.7}
#ai-out{margin-top:18px}
.ai-sec{font-family:"Noto Serif SC","Songti SC",serif;color:var(--red);font-size:17px;margin:18px 0 10px;padding-left:10px;border-left:4px solid var(--red)}
.ai-parse{font-size:13.5px;color:var(--ink-soft);margin-bottom:8px;line-height:1.9}
.ai-chip{display:inline-block;font-size:12.5px;padding:2px 8px;border-radius:6px;margin:2px 3px 2px 0;background:#e6f1ef;color:#2a6a65}
.ai-chip.tp{background:#f4e6e0;color:var(--red-deep)}
.ai-chip.miss{background:#f3efe6;color:#8a7d68}
.ai-chip.bad{background:#fbe4e1;color:var(--red-bad)}
.ai-card{background:var(--bg-panel);border:1px solid var(--border);border-radius:var(--radius);padding:14px 16px;margin-bottom:12px;box-shadow:var(--shadow)}
.ai-card.top{border:2px solid var(--gold-soft)}
.ai-ch{display:flex;justify-content:space-between;align-items:baseline;gap:10px;flex-wrap:wrap}
.ai-ch h3{margin:0;font-size:18px;color:var(--red-deep)}
.ai-ch h3 small{font-family:inherit;font-size:13px;color:var(--ink-soft);font-weight:400;margin-left:6px}
.ai-bar{position:relative;height:8px;width:140px;background:#efe6d2;border-radius:6px;overflow:hidden;display:inline-block;vertical-align:middle;margin-left:6px}
.ai-bar i{position:absolute;left:0;top:0;bottom:0;background:linear-gradient(90deg,#d9b45c,#8C2F27)}
.ai-pct{font-size:13px;color:var(--ink-soft);white-space:nowrap}
.ai-row{display:grid;grid-template-columns:4.8em minmax(0,1fr);gap:4px 10px;font-size:14px;line-height:1.75;margin-top:6px}
.ai-row dt{color:var(--ink-soft)}
.ai-row dd{margin:0}
.ai-link{color:#2a6a65;cursor:pointer;text-decoration:underline;text-decoration-style:dotted;text-underline-offset:3px}
.ai-link:hover{color:var(--red)}
.ai-src{font-size:12.5px;color:#8a7d68;margin-top:8px}
.ai-list{display:grid;grid-template-columns:repeat(auto-fill,minmax(210px,1fr));gap:8px}
.ai-item{background:var(--bg-panel);border:1px solid var(--border);border-radius:8px;padding:8px 12px;cursor:pointer;font-size:14px}
.ai-item:hover{border-color:var(--red)}
.ai-item small{display:block;color:#8a7d68;font-size:12px}
.ai-back{display:inline-block;margin-bottom:10px;padding:5px 12px;border:1px solid var(--border);border-radius:8px;cursor:pointer;font-size:13px;background:var(--bg-panel)}
.ai-back:hover{border-color:var(--red)}
.ai-table{border-collapse:collapse;width:100%;font-size:14px}
.ai-table th,.ai-table td{border:1px solid var(--border);padding:7px 10px;text-align:left;vertical-align:top}
.ai-table th{background:#f4e9d0;color:var(--red-deep);white-space:nowrap}
.ai-empty{padding:18px;color:var(--ink-soft);background:var(--bg-panel);border:1px dashed var(--border);border-radius:10px}
.ai-zty{display:inline-block;margin:6px 0 0 10px;padding:3px 10px;border-radius:14px;background:#4a2f1d;color:#f6ead8!important;font-size:12.5px;text-decoration:none!important}
.ai-zty:hover{background:#8C2F27}
td .ai-zty{margin:6px 0 0 0}
.ai-welcome-tip{margin:0 0 16px;padding:12px 16px;border-radius:10px;background:#e6f1ef;border:1px solid #b9d8d2;font-size:14px;cursor:pointer}
.ai-welcome-tip b{color:#1f4f45}
@media(max-width:700px){.ai-ask{flex-direction:column}.ai-go{padding:12px}.ai-bar{width:90px}.ai-row{grid-template-columns:4em minmax(0,1fr)}.ai-table{font-size:13px}.ai-table th,.ai-table td{padding:6px}}
`;
const MODES = [
  ['auto', '智能问答', '直接输入：症状、病名、方名或药名都可以，例如「咳嗽，痰黄稠，发热，舌红苔黄，脉滑数」或「逍遥散的组成」'],
  ['diag', '症状辨证', '输入症状（用逗号或空格分开），舌象、脉象写上会更准，例如：胃脘隐痛，喜温喜按，泛吐清水，便溏，舌淡苔白，脉沉迟'],
  ['dis', '病证查询', '输入病名，例如：胃痛 / 不寐 / 月经先期 / 针眼'],
  ['fml', '方剂查询', '输入方名，例如：补中益气汤 / 血府逐瘀汤 / 银翘'],
  ['herb', '中药查询', '输入药名，例如：黄芪 / 柴胡 / 半夏'],
];
const EXAMPLES = {
  auto: ['咳嗽，痰黄稠，发热，口渴，舌红苔黄，脉滑数', '胃痛怎么治', '逍遥散的组成', '黄芪的功效', '失眠多梦，心悸健忘，面色萎黄，舌淡，脉细弱'],
  diag: ['恶寒重发热轻，无汗，头身痛，鼻塞流清涕，苔薄白，脉浮紧', '胃脘隐痛，喜温喜按，泛吐清水，便溏，舌淡苔白，脉沉迟', '头晕耳鸣，腰膝酸软，五心烦热，盗汗，舌红少苔，脉细数', '经期提前，量多色淡，神疲乏力，气短懒言'],
  dis: ['感冒', '胃痛', '不寐', '月经先期', '湿疹'], fml: ['补中益气汤', '血府逐瘀汤', '银翘散', '六味地黄丸'], herb: ['黄芪', '柴胡', '半夏', '当归'],
};
let mode = 'auto', hist = [];
/* ---------- 坐堂医联动：有对应病例的证型显示「去接诊」 ---------- */
const ZTY = 'https://zuotangyi.120360.xyz/';
const ZC = { keys: new Map(), dis: new Set(), state: 0 };
function loadCases() {
  if (ZC.state) return; ZC.state = 1;
  const sc = document.createElement('script'); sc.src = ZTY + 'cases.js'; sc.async = true;
  sc.onload = () => { (root.CASES || []).forEach(c => { const ok = (c.syn || []).find(o => o[2]); if (!ok) return;
      ZC.dis.add(c.d); ZC.keys.set(disKey(c.d) + '|' + norm(ok[0]).replace(/证$/, ''), { d: c.d, s: ok[0] }); });
    ZC.state = 2; decorate(); };
  sc.onerror = () => { ZC.state = 3; };
  document.head.appendChild(sc);
}
function decorate() {
  if (ZC.state !== 2) return;
  document.querySelectorAll('#ai-view [data-zkey]:not([data-zdone])').forEach(el => {
    el.setAttribute('data-zdone', 1); const c = ZC.keys.get(el.getAttribute('data-zkey')); if (!c) return;
    const a = document.createElement('a'); a.className = 'ai-zty'; a.target = '_blank'; a.rel = 'noopener';
    a.href = ZTY + '#' + encodeURIComponent('接诊/' + c.d + '/' + c.s);
    a.textContent = el.tagName === 'TD' ? '🩺 接诊' : '🩺 去坐堂医接诊这个证型的病例';
    (el.querySelector('.ai-src') || el).appendChild(a);
  });
  document.querySelectorAll('#ai-view [data-zdis]:not([data-zdone])').forEach(el => {
    el.setAttribute('data-zdone', 1); const d = el.getAttribute('data-zdis'); if (!ZC.dis.has(d)) return;
    const a = document.createElement('a'); a.className = 'ai-zty'; a.target = '_blank'; a.rel = 'noopener';
    a.href = ZTY + '#' + encodeURIComponent('证型/' + d); a.textContent = '🩺 坐堂医：「' + d + '」证型总览与病例练习';
    el.appendChild(a);
  });
}
const $ = s => document.querySelector(s);
const VIEWS = ['welcome', 'chapter-view', 'formulary-view', 'dongshi-view', 'linzheng-view', 'beiyao-view'];

function showAI() {
  build(); loadCases();
  VIEWS.forEach(id => { const e = document.getElementById(id); if (e) e.style.display = 'none'; });
  $('#ai-view').style.display = 'block';
  document.querySelectorAll('.chapter-item').forEach(e => e.classList.remove('active'));
  const sb = document.getElementById('sidebar'); if (sb) sb.classList.remove('show');
  window.scrollTo(0, 0);
  setTimeout(() => { const t = $('#ai-q'); if (t && !t.value) t.focus(); }, 50);
}
function hideAI() { const v = document.getElementById('ai-view'); if (v) v.style.display = 'none'; }

function renderShell() {
  const m = MODES.find(x => x[0] === mode);
  $('#ai-view').innerHTML = `
  <h2>🤖 智能助手</h2>
  <p class="ai-lead">根据本站教材内容（${KB.syn.length} 个证型 · ${KB.dis.size} 个病证 · ${KB.fml.size} 首方剂 · ${new Set([...KB.herb.keys(), ...KB.herbIdx.keys()]).size} 味药）即时检索、辨证打分。所有答案都来自本站讲义原文，可点「出处」回到原章节复习。</p>
  <div class="ai-tabs">${MODES.map(x => `<span class="ai-tab ${x[0] === mode ? 'on' : ''}" data-ai="mode" data-k="${x[0]}">${x[1]}</span>`).join('')}</div>
  <div class="ai-ask"><textarea id="ai-q" placeholder="${esc(m[2])}" rows="2"></textarea><button class="ai-go" data-ai="go">查询</button></div>
  <div class="ai-ex">${(EXAMPLES[mode] || []).map(x => `<span data-ai="ex">${esc(x)}</span>`).join('')}</div>
  <p class="ai-note">提示：症状之间用逗号或空格隔开；口语也能识别（如“拉肚子”“怕冷”“睡不着”）。本工具用于中医学习与考试复习，辨证结果是根据教材条文的匹配程度排序，不能代替执业医师面诊，不作为诊疗依据。</p>
  <div id="ai-out"></div>`;
}

const pct = s => Math.round(Math.min(1, s) * 100);
function fmlLink(text) {
  if (!text) return '';
  return String(text).split(/(或|合|、|，|,|；|\s+)/).map(p => {
    const m = p.match(/^(.*?)(（[^）]*）|\([^)]*\)|加减|加味)*$/), n = baseName(m ? m[1] : p);
    if (n.length >= 2 && KB.fml.has(norm(n))) return `<span class="ai-link" data-ai="fml" data-k="${esc(n)}">${esc(n)}</span>` + esc(p.slice(p.indexOf(n) + n.length));
    return esc(p);
  }).join('');
}
function herbLinks(list) { return list.map(h => `<span class="ai-link" data-ai="herb" data-k="${esc(baseName(h))}">${esc(h)}</span>`).join('、'); }
function srcLinks(srcs) { return (srcs || []).filter(s => s.k !== undefined).map((s, i) => `<span class="ai-link" data-ai="src" data-src='${esc(JSON.stringify(s))}'>${esc(s.label)}</span>`).join('　'); }

function renderDiag(q) {
  const R = diagnose(q, 8), Q = R.Q;
  let h = `<div class="ai-sec">症状辨证</div><div class="ai-parse">识别到的症状：${Q.segs.map(s => `<span class="ai-chip">${esc(s.t)}</span>`).join('') || '—'}
   ${Q.tp.size ? '　舌脉：' + [...Q.tp].map(f => `<span class="ai-chip tp">${esc(f)}</span>`).join('') : ''}</div>`;
  if (!R.list.length) return h + `<div class="ai-empty">没有找到匹配的证型。可以换个说法，或多写几个症状、加上舌象和脉象。</div>`;
  const dis = []; R.list.forEach(x => { if (!dis.includes(x.r.dis)) dis.push(x.r.dis); });
  h += `<div class="ai-parse">可能涉及的病证：${dis.slice(0, 6).map(d => `<span class="ai-link" data-ai="dis" data-k="${esc(d)}">${esc(d)}</span>`).join('　')}</div>`;
  R.list.forEach((x, i) => {
    const r = x.r;
    h += `<div class="ai-card ${i === 0 ? 'top' : ''}" data-zkey="${esc(r.key)}">
    <div class="ai-ch"><h3>${i + 1}. <span class="ai-link" data-ai="dis" data-k="${esc(r.dis)}">${esc(r.dis)}</span> · ${esc(r.syn)}<small>${esc(r.dept || '')}</small></h3>
      <span class="ai-pct">匹配度 ${pct(x.score)}%<span class="ai-bar"><i style="width:${pct(x.score)}%"></i></span></span></div>
    <dl class="ai-row">
      <dt>符合</dt><dd>${x.hit.map(m => `<span class="ai-chip" title="${esc(m.u)} ≈ ${esc(m.p)}">${esc(m.p)}</span>`).join('')}${x.tpHit.map(f => `<span class="ai-chip tp">${esc(f)}</span>`).join('')}</dd>
      ${x.conf.length ? `<dt>不符</dt><dd>${x.conf.map(c => `<span class="ai-chip bad">${esc(c)}</span>`).join('')}</dd>` : ''}
      ${x.miss.length ? `<dt>还需确认</dt><dd>${x.miss.slice(0, 8).map(m => `<span class="ai-chip miss">${esc(m)}</span>`).join('')}</dd>` : ''}
      <dt>主症</dt><dd>${esc(r.sym)}</dd>
      ${r.meth ? `<dt>治法</dt><dd>${esc(r.meth)}</dd>` : ''}
      ${r.fml ? `<dt>方剂</dt><dd>${fmlLink(r.fml)}</dd>` : ''}
      ${r.herbs ? `<dt>药物</dt><dd>${herbLinks(splitPhr(r.herbs))}</dd>` : ''}
    </dl><div class="ai-src">出处：${srcLinks([r.src])}</div></div>`;
  });
  if (R.ask.length) h += `<div class="ai-sec">还可以追问</div><div class="ai-parse">下面这些表现能帮助区分上面几个证型，有的话补充进去再查一次：<br>${R.ask.map(a => `<span class="ai-chip miss ai-link" data-ai="add" data-k="${esc(a)}">＋ ${esc(a)}</span>`).join('')}</div>`;
  const by = []; Q.segs.forEach(s => searchNames(s.t, ['sym'], 2).forEach(x => { if (x.s >= 0.7 && !by.some(y => y.name === x.name)) by.push(x); }));
  if (by.length) h += `<div class="ai-sec">症状备要参考</div><div class="ai-list">${by.slice(0, 8).map(x => `<div class="ai-item" data-ai="sym" data-k="${x.item.i}">${esc(x.name)}<small>${esc(x.item.cat)}</small></div>`).join('')}</div>`;
  return h;
}

function renderDis(d) {
  const m = new Map();                     // 同一证型在几处教材都出现时合并成一行
  for (const s of d.syns) { const o = m.get(s.key);
    if (!o) m.set(s.key, Object.assign({}, s, { labs: [s.src.label.split(' · ')[0]] }));
    else { if (!o.labs.includes(s.src.label.split(' · ')[0])) o.labs.push(s.src.label.split(' · ')[0]);
      if (!o.herbs && s.herbs) o.herbs = s.herbs; if (s.sym.length > o.sym.length) o.sym = s.sym; if (!o.meth) o.meth = s.meth; if (!o.fml) o.fml = s.fml; } }
  const syns = [...m.values()];
  return `<div class="formula-detail-box">
   <h2 class="fd-title">${esc(d.name)}${d.alias.length ? `<small style="font-size:14px;color:var(--ink-soft);margin-left:8px">（${esc(d.alias.join('、'))}）</small>` : ''}</h2>
   ${d.dept ? `<div class="fd-meta"><b>科别：</b>${esc(d.dept)}</div>` : ''}
   ${d.def ? `<div class="fd-section-title">概述</div><div class="fd-text">${esc(d.def)}</div>` : ''}
   ${d.patho ? `<div class="fd-section-title">病因病机</div><div class="fd-text">${esc(d.patho)}</div>` : ''}
   <div class="fd-section-title">辨证论治（${syns.length} 个证型）</div>
   <div style="overflow-x:auto"><table class="ai-table"><thead><tr><th>证型</th><th>主症</th><th>治法</th><th>方剂</th>${syns.some(s => s.herbs) ? '<th>药物</th>' : ''}</tr></thead><tbody>
   ${syns.map(s => `<tr><td data-zkey="${esc(s.key)}"><b>${esc(s.syn)}</b><div class="ai-src">${esc(s.labs.join('、'))}</div></td><td>${esc(s.sym)}</td><td>${esc(s.meth)}</td><td>${fmlLink(s.fml)}</td>${syns.some(z => z.herbs) ? `<td>${s.herbs ? herbLinks(splitPhr(s.herbs)) : ''}</td>` : ''}</tr>`).join('')}
   </tbody></table></div>
   ${d.notes ? `<div class="fd-section-title">临证要点</div><div class="fd-text">${esc(d.notes)}</div>` : ''}
   <div class="ai-src">出处：${srcLinks(d.srcs)}</div><div class="ai-src" data-zdis="${esc(d.name)}"></div></div>`;
}

function renderFml(f) {
  const users = KB.syn.filter(s => s.fml && s.fml.includes(f.name));
  const comp = f.comp.length ? `<table class="fd-comp-table"><thead><tr><th>药物</th><th>用量</th></tr></thead><tbody>${f.comp.map(c => `<tr><td><span class="ai-link" data-ai="herb" data-k="${esc(baseName(c.herb))}">${esc(c.herb)}</span></td><td>${esc(c.amount)}</td></tr>`).join('')}</tbody></table>`
    : f.compText ? `<div class="fd-text">${herbLinks(splitPhr(f.compText))}</div>` : '<div class="fd-text">—</div>';
  return `<div class="formula-detail-box">
   <h2 class="fd-title">${esc(f.name)}</h2>
   <div class="fd-meta">${f.category ? `<b>分类：</b>${esc(f.category)}　` : ''}${f.source ? `<b>出处：</b>${esc(f.source)}` : ''}</div>
   <div class="fd-section-title">组成</div>${comp}
   ${f.usage ? `<div class="fd-section-title">用法</div><div class="fd-text">${esc(f.usage)}</div>` : ''}
   ${f.func ? `<div class="fd-section-title">功用</div><div class="fd-text">${esc(f.func)}</div>` : ''}
   ${f.ind ? `<div class="fd-section-title">主治</div><div class="fd-text">${esc(f.ind)}</div>` : ''}
   ${users.length ? `<div class="fd-section-title">本站教材中用于（${users.length}）</div><div class="ai-list">${users.slice(0, 30).map(s => `<div class="ai-item" data-ai="dis" data-k="${esc(s.dis)}">${esc(s.dis)} · ${esc(s.syn)}<small>${esc(s.src.label)}</small></div>`).join('')}</div>` : ''}
   <div class="ai-src">${f.srcs.length ? '查看原文：' + srcLinks(f.srcs) : ''}</div>
   <div class="ai-src">剂量为教材常用量，仅供学习参考。</div></div>`;
}

function renderHerb(name) {
  const h = KB.herb.get(name) || { name };
  const fs = new Set();
  for (const [k, set] of KB.herbIdx) if (k === name || (k.length - name.length <= 2 && k.length > name.length && k.endsWith(name))) set.forEach(x => fs.add(x));
  const list = [...fs].sort((a, b) => a.length - b.length);
  return `<div class="formula-detail-box">
   <h2 class="fd-title">${esc(h.raw || name)}</h2>
   ${h.cat ? `<div class="fd-meta"><b>分类：</b>${esc(h.cat)}</div>` : ''}
   ${h.xw ? `<div class="fd-section-title">性味归经</div><div class="fd-text">${esc(h.xw)}</div>` : ''}
   ${h.gx ? `<div class="fd-section-title">主要功效</div><div class="fd-text">${esc(h.gx)}</div>` : ''}
   ${h.extra ? `<div class="fd-section-title">补充</div><div class="fd-text">${esc(h.extra)}</div>` : ''}
   ${!h.xw ? `<div class="fd-text" style="color:var(--ink-soft)">本站中药学讲义暂未单列此药，下面是含有它的方剂。</div>` : ''}
   <div class="fd-section-title">含此药的方剂（${list.length}）</div>
   ${list.length ? `<div class="ai-list">${list.map(n => `<div class="ai-item" data-ai="fml" data-k="${esc(n)}">${esc(n)}<small>${esc((KB.fml.get(norm(n)) || {}).func || '')}</small></div>`).join('')}</div>` : '<div class="fd-text">—</div>'}
   ${h.src ? `<div class="ai-src">查看原文：${srcLinks([h.src])}</div>` : ''}</div>`;
}

function renderNames(q, kinds, title) {
  const r = searchNames(q, kinds, 24);
  const lab = { fml: '方剂', herb: '中药', dis: '病证', sym: '症状备要' };
  if (!r.length) return `<div class="ai-sec">${title}</div><div class="ai-empty">没有找到「${esc(q)}」，换个关键字试试。</div>`;
  const best = r[0];
  if (best.s >= 0.99 && (r.length === 1 || r[1].s < 0.99)) return detail(best.kind, best.kind === 'herb' ? best.name : best.kind === 'sym' ? best.item.i : best.item, true);
  return `<div class="ai-sec">${title}</div><div class="ai-list">${r.map(x => `<div class="ai-item" data-ai="${x.kind}" data-k="${esc(x.kind === 'sym' ? x.item.i : x.name)}">${esc(x.name)}<small>${lab[x.kind]}${x.kind === 'fml' && x.item.func ? ' · ' + esc(x.item.func) : ''}${x.kind === 'dis' ? ' · ' + x.item.syns.length + ' 个证型' : ''}</small></div>`).join('')}</div>`;
}

function renderSym(i) {
  const e = (G('BEIYAO_ENTRIES') || [])[i]; if (!e) return '';
  return `<div class="formula-detail-box"><h2 class="fd-title">${esc(e.name)}</h2><div class="fd-meta"><b>分类：</b>${esc(e.category)}</div>
   <div class="fd-section-title">辨证论治要点</div><div class="fd-text" style="white-space:pre-line">${esc(e.digest)}</div>
   ${e.formulas && e.formulas !== '参见相关条目' ? `<div class="fd-section-title">涉及方剂</div><div class="fd-text">${fmlLink(e.formulas)}</div>` : ''}
   <div class="ai-src">查看原文：<span class="ai-link" data-ai="src" data-src='${esc(JSON.stringify({ k: 'by', i, label: '' }))}'>临床症状指南备要 · ${esc(e.name)}</span>
   ｜ <span class="ai-link" data-ai="diagsym" data-k="${esc(e.name)}">用「${esc(e.name)}」做症状辨证</span></div></div>`;
}

function detail(kind, k, inline) {
  let body = '';
  if (kind === 'fml') { const f = KB.fml.get(norm(k)); body = f ? renderFml(f) : renderNames(k, ['fml'], '方剂'); }
  else if (kind === 'herb') body = renderHerb(baseName(k));
  else if (kind === 'dis') { const d = typeof k === 'object' ? k : KB.dis.get(disKey(k)); body = d ? renderDis(d) : renderNames(k, ['dis'], '病证'); }
  else if (kind === 'sym') body = renderSym(+k);
  return inline ? body : body;
}

function out(html, push) {
  const o = $('#ai-out'); if (!o) return;
  if (push && o.innerHTML) hist.push(o.innerHTML);
  o.innerHTML = (hist.length && push ? '<span class="ai-back" data-ai="back">← 返回上一步</span>' : '') + html;
  o.scrollIntoView({ behavior: 'smooth', block: 'start' });
  decorate();
}

function run() {
  const q = ($('#ai-q').value || '').trim(); if (!q) { $('#ai-q').focus(); return; }
  hist = [];
  let h = '';
  if (mode === 'diag') h = renderDiag(q);
  else if (mode === 'dis') h = renderNames(q.replace(FILLER, ''), ['dis'], '病证');
  else if (mode === 'fml') h = renderNames(q.replace(FILLER, ''), ['fml'], '方剂');
  else if (mode === 'herb') h = renderNames(q.replace(FILLER, ''), ['herb'], '中药');
  else {
    const it = intent(q);
    if (it.type === 'diag') h = renderDiag(q);
    else if (it.type === 'fml') h = renderFml(it.item);
    else if (it.type === 'herb') h = renderHerb(it.item.name);
    else if (it.type === 'dis') h = renderDis(it.item);
    else {
      const names = searchNames(it.core, ['dis', 'fml', 'herb', 'sym'], 16);
      const d = diagnose(q, 5);
      h = names.length ? renderNames(it.core, ['dis', 'fml', 'herb', 'sym'], '相关条目') : '';
      if (d.list.length) h += renderDiag(q).replace('<div class="ai-sec">症状辨证</div>', '<div class="ai-sec">按症状辨证</div>');
      if (!h) h = `<div class="ai-empty">没有找到相关内容。可以输入病名、方名、药名，或者用逗号隔开的一组症状。</div>`;
    }
    if (it.also && it.also.length) h += `<div class="ai-parse" style="margin-top:10px">同名条目：${it.also.map(a => `<span class="ai-link" data-ai="${a.kind}" data-k="${esc(a.item.name)}">${esc(a.item.name)}（${{ fml: '方剂', herb: '中药', dis: '病证' }[a.kind]}）</span>`).join('　')}</div>`;
  }
  out(h, false);
}

function openSrc(s) {
  hideAI();
  try {
    if (s.k === 'ch') root.openChapter(s.si, s.ci);
    else if (s.k === 'lz') { root.showLinzheng(); curLinzhengList = G('LINZHENG_ENTRIES'); root.showLinzhengDetail(s.i); }
    else if (s.k === 'fm') { root.showFormulary(); curFormulaList = G('FORMULAS'); root.showFormulaDetail(s.i); }
    else if (s.k === 'by') { root.showBeiyao(); curBeiyaoList = G('BEIYAO_ENTRIES'); root.showBeiyaoDetail(s.i); }
  } catch (e) { console.warn('[智能助手] 打开原文失败', e); }
}
/* global curLinzhengList, curFormulaList, curBeiyaoList */

function onClick(e) {
  const b = e.target.closest('[data-ai]'); if (!b) return;
  const a = b.dataset.ai, k = b.dataset.k;
  if (a === 'mode') { mode = k; const v = $('#ai-q').value; renderShell(); $('#ai-q').value = v; return; }
  if (a === 'go') return run();
  if (a === 'ex') { $('#ai-q').value = b.textContent; return run(); }
  if (a === 'back') { const h = hist.pop(); if (h != null) { $('#ai-out').innerHTML = (hist.length ? '<span class="ai-back" data-ai="back">← 返回上一步</span>' : '') + h.replace(/^<span class="ai-back"[^>]*>[^<]*<\/span>/, ''); } return; }
  if (a === 'src') { try { openSrc(JSON.parse(b.dataset.src)); } catch (_) {} return; }
  if (a === 'add') { const t = $('#ai-q'); t.value = t.value.replace(/[，,\s]*$/, '') + '，' + k; mode = mode === 'auto' ? 'auto' : 'diag'; return run(); }
  if (a === 'diagsym') { mode = 'diag'; renderShell(); $('#ai-q').value = k; return run(); }
  if (['fml', 'herb', 'dis', 'sym'].includes(a)) out(detail(a, k), true);
}

function init() {
  if (!document.getElementById('main') || document.getElementById('ai-view')) return;
  const st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);
  const btn = document.createElement('div'); btn.id = 'ai-btn'; btn.textContent = '🤖 智能助手 · 症状辨证';
  const anchor = document.getElementById('beiyao-btn') || document.getElementById('home-btn');
  if (anchor) anchor.insertAdjacentElement('afterend', btn); else document.getElementById('sidebar').prepend(btn);
  btn.addEventListener('click', showAI);
  const v = document.createElement('div'); v.id = 'ai-view'; document.getElementById('main').appendChild(v);
  const wel = document.getElementById('welcome');
  if (wel) { const tip = document.createElement('div'); tip.className = 'ai-welcome-tip';
    tip.innerHTML = '🤖 <b>新功能：智能助手</b>　输入症状，按教材列出可能的证型、治法和方药；也能查病证、方剂、中药。<span class="ai-link">点这里试试 →</span>';
    tip.addEventListener('click', showAI); const h2 = wel.querySelector('h2'); if (h2) h2.insertAdjacentElement('afterend', tip); else wel.prepend(tip); }
  // 切到其他页面时自动隐藏助手
  ['showHome', 'openChapter', 'showFormulary', 'showDongshi', 'showLinzheng', 'showBeiyao'].forEach(n => {
    const f = root[n]; if (typeof f !== 'function') return;
    root[n] = function () { hideAI(); return f.apply(this, arguments); };
  });
  v.addEventListener('click', onClick);
  v.addEventListener('keydown', e => { if (e.target.id === 'ai-q' && e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); run(); } });
  build(); renderShell();
  const fromHash = () => { const m = (location.hash + '&' + location.search).match(/[#&?]ai(?:=([^&]*))?(?:&|$)/); if (!m) return;
    showAI(); if (m[1]) { mode = 'auto'; renderShell(); $('#ai-q').value = decodeURIComponent(m[1]); run(); } };
  fromHash(); addEventListener('hashchange', fromHash);
}
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})(typeof window !== 'undefined' ? window : globalThis);
