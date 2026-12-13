(() => {
'use strict';

/* ---------- 共通 ---------- */
const store = {
  get(k){ try { return localStorage.getItem(k); } catch (e) { return null; } },
  set(k, v){ try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch (e) {} }
};
const $ = (s, el = document) => el.querySelector(s);
const esc = s => String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const sgn = n => (n > 0 ? '+' : '') + n;
const sc = n => n > 0 ? 'pos' : n < 0 ? 'neg' : 'zero';
const pct = (v, d = 1) => v == null ? '–' : (v * 100).toFixed(d) + '%';
const dec = (v, d = 2) => v == null ? '–' : v.toFixed(d);
const sdec = (v, d = 1) => {
  if (v == null) return '–';
  const r = Number(v.toFixed(d));
  return (r > 0 ? '+' : r === 0 ? '±' : '') + r.toFixed(d);
};
const WD = ['日','月','火','水','木','金','土'];
const mdw = key => { const [y, m, d] = key.split('-').map(Number); return `${m}/${d}(${WD[new Date(y, m - 1, d).getDay()]})`; };
const md = g => { const [, m, d] = g.終了.slice(0, 10).split('-').map(Number); return `${m}/${d}`; };
const link = name => `#/stats/${encodeURIComponent(name)}`;

let DATA = null, GAMES = [], GBYID = {}, STATS = {}, RANKS = {}, TITLES = {}, BADS = {}, ALLP = null, AVGV = {}, MIN = 3;
const STATE = { mine: store.get('pgh.mine') === '1', chart: store.get('pgh.chart') || 'avg' };
const ME = () => { const v = store.get('pgh.me'); return v && STATS[v] ? v : null; };

/* ---------- 役満 ---------- */
const isYaku = h => h.結果 !== '流局' && !!h.和了 && (!!h.役満 || h.打点 / (h.親 === h.和了 ? 1.5 : 1) >= 32000);
const yakuName = h => h.役満 || '役満(名前未登録)';

/* ---------- 集計 ---------- */
function computeStats(games) {
  const S = {};
  const mk = n => ({ name: n, g: 0, total: 0, ranks: [0,0,0,0], rankSum: 0, busts: 0, hands: 0, wins: 0, tsumo: 0,
    han: 0, pts: 0, mangan: 0, deal: 0, dealPts: 0, riichi: 0, riichiWin: 0, riichiDeal: 0, draws: 0, tenpai: 0, yakuman: 0, yaku: [], log: [] });
  for (const g of games) {
    g.席順.forEach((n, i) => {
      const s = S[n] || (S[n] = mk(n));
      const r = g.順位.indexOf(n);
      s.g++; s.total += g.スコア[i]; s.ranks[r]++; s.rankSum += r + 1;
      if (g.最終持ち点[i] < 0) s.busts++;
      s.log.push({ id: g.id, score: g.スコア[i], rank: r + 1 });
      for (const h of g.局) {
        s.hands++;
        const rii = h.リーチ.includes(n);
        if (rii) s.riichi++;
        if (h.結果 === '流局') {
          s.draws++;
          if (h.聴牌.includes(n)) s.tenpai++;
        } else {
          if (h.和了 === n) {
            s.wins++;
            if (h.結果 === 'ツモ') s.tsumo++;
            s.han += h.翻; s.pts += h.打点;
            if (h.打点 >= (h.親 === n ? 12000 : 8000)) s.mangan++;
            if (rii) s.riichiWin++;
            if (isYaku(h)) { s.yakuman++; s.yaku.push({ g, h }); }
          }
          if (h.結果 === 'ロン' && h.放銃 === n) {
            s.deal++; s.dealPts += h.打点;
            if (rii) s.riichiDeal++;
          }
        }
      }
    });
  }
  for (const s of Object.values(S)) derive(s);
  return S;
}
function derive(s) {
  {
    const sc_ = s.log.map(x => x.score);
    s.avg = s.total / s.g; s.avgRank = s.rankSum / s.g;
    s.top = s.ranks[0] / s.g; s.renTai = (s.ranks[0] + s.ranks[1]) / s.g; s.avoid4 = 1 - s.ranks[3] / s.g;
    s.maxScore = Math.max(...sc_); s.minScore = Math.min(...sc_); s.bust = s.busts / s.g;
    s.win = s.hands ? s.wins / s.hands : null;
    s.tsumoRate = s.wins ? s.tsumo / s.wins : null;
    s.dealRate = s.hands ? s.deal / s.hands : null;
    s.avgHan = s.wins ? s.han / s.wins : null;
    s.avgPts = s.wins ? s.pts / s.wins : null;
    s.manganRate = s.wins ? s.mangan / s.wins : null;
    s.dealAvgPts = s.deal ? s.dealPts / s.deal : null;
    s.riichiRate = s.hands ? s.riichi / s.hands : null;
    s.riichiWinRate = s.riichi ? s.riichiWin / s.riichi : null;
    s.riichiDealRate = s.riichi ? s.riichiDeal / s.riichi : null;
    s.drawRate = s.hands ? s.draws / s.hands : null;
    s.tenpaiRate = s.draws ? s.tenpai / s.draws : null;
  }
}

const METRICS = [
  { key:'avg', grp:'成績', label:'平均スコア', title:'鉄麻王', worst:'紙麻王', better:'high', get:s=>s.avg, fmt:v=>sdec(v,1), cls:true,
    desc:'1半荘ごとのスコア(ウマ・オカ込み)の平均です。多い順。', sub:s=>`${s.g}半荘` },
  { key:'total', grp:'成績', label:'総スコア', poolMembers:true, favg:v=>sdec(v,1), title:'稼ぎ頭', worst:'貢ぎ王', better:'high', get:s=>s.total, fmt:v=>sgn(v), cls:true,
    desc:'全半荘のスコアの合計です。多い順。', sub:s=>`${s.g}半荘` },
  { key:'avgRank', grp:'成績', label:'平均順位', title:'安定王', better:'low', get:s=>s.avgRank, fmt:v=>dec(v,2),
    desc:'半荘ごとの順位の平均です。小さいほど上位。', sub:s=>`${s.g}半荘` },
  { key:'top', grp:'成績', label:'トップ率', title:'トップ請負人', better:'high', get:s=>s.top, fmt:v=>pct(v),
    desc:'1位になった半荘の割合です。', sub:s=>`${s.ranks[0]}/${s.g}半荘` },
  { key:'renTai', grp:'成績', label:'連対率', better:'high', get:s=>s.renTai, fmt:v=>pct(v),
    desc:'1位または2位になった半荘の割合です。', sub:s=>`${s.ranks[0]+s.ranks[1]}/${s.g}半荘` },
  { key:'avoid4', grp:'成績', label:'4着回避率', title:'鉄壁', worst:'ラス王', better:'high', get:s=>s.avoid4, fmt:v=>pct(v),
    desc:'4位にならなかった半荘の割合です。', sub:s=>`${s.g-s.ranks[3]}/${s.g}半荘` },
  { key:'maxScore', grp:'成績', label:'最高スコア', poolMembers:true, favg:v=>sdec(v,1), title:'ビッグウェーブ', better:'high', get:s=>s.maxScore, fmt:v=>sgn(v), cls:true,
    desc:'1半荘での最高スコアです。', sub:s=>`${s.g}半荘` },
  { key:'minScore', grp:'成績', label:'最低スコア', poolMembers:true, favg:v=>sdec(v,1), worst:'どん底王', better:'high', get:s=>s.minScore, fmt:v=>sgn(v), cls:true,
    desc:'1半荘での最低スコアです。大きいほど、大負けが少ないことになります。', sub:s=>`${s.g}半荘` },
  { key:'bust', grp:'成績', label:'飛び率', worst:'ハコテン王', better:'low', get:s=>s.bust, fmt:v=>pct(v),
    desc:'持ち点がマイナスになって終わった半荘の割合です。少ない順。', sub:s=>`${s.busts}/${s.g}半荘` },

  { key:'win', grp:'和了・放銃', label:'あがり率', title:'あがり王', worst:'見学王', better:'high', get:s=>s.win, fmt:v=>pct(v),
    desc:'あがった局 ÷ 参加した局。', sub:s=>`${s.wins}/${s.hands}局` },
  { key:'tsumoRate', grp:'和了・放銃', label:'ツモ率', title:'ツモ神', better:'high', get:s=>s.tsumoRate, fmt:v=>pct(v),
    desc:'あがりのうち、ツモあがりの割合です。', sub:s=>`${s.tsumo}/${s.wins}回` },
  { key:'dealRate', grp:'和了・放銃', label:'放銃率', title:'守備の鬼', worst:'フリコミ王', better:'low', get:s=>s.dealRate, fmt:v=>pct(v),
    desc:'ロンされた局 ÷ 参加した局。少ない順。', sub:s=>`${s.deal}/${s.hands}局` },
  { key:'avgHan', grp:'和了・放銃', label:'平均あがり翻数', better:'high', get:s=>s.avgHan, fmt:v=>dec(v,2)+'翻',
    desc:'あがった時の翻数の平均です。', sub:s=>`${s.wins}回あがり` },
  { key:'avgPts', grp:'和了・放銃', label:'平均打点', title:'高打点王', worst:'安手王', better:'high', get:s=>s.avgPts, fmt:v=>Math.round(v)+'点',
    desc:'あがり点(本場・供託を除く)の平均です。', sub:s=>`${s.wins}回あがり` },
  { key:'manganRate', grp:'和了・放銃', label:'満貫以上割合', title:'満貫ハンター', better:'high', get:s=>s.manganRate, fmt:v=>pct(v),
    desc:'あがりのうち、満貫以上の割合です。', sub:s=>`${s.mangan}/${s.wins}回` },
  { key:'dealAvgPts', grp:'和了・放銃', label:'放銃平均打点', worst:'高額放銃王', better:'low', get:s=>s.dealAvgPts, fmt:v=>Math.round(v)+'点',
    desc:'放銃した時の、相手の打点の平均です。小さい順。', sub:s=>`${s.deal}回放銃` },

  { key:'riichiRate', grp:'リーチ', label:'リーチ率', title:'リーチ魔', better:'high', get:s=>s.riichiRate, fmt:v=>pct(v),
    desc:'リーチをかけた局 ÷ 参加した局。', sub:s=>`${s.riichi}/${s.hands}局` },
  { key:'riichiWinRate', grp:'リーチ', label:'リーチ時あがり率', title:'リーチ巧者', worst:'空リーチ王', better:'high', get:s=>s.riichiWinRate, fmt:v=>pct(v),
    desc:'リーチをかけた局のうち、自分があがった割合です。', sub:s=>`${s.riichiWin}/${s.riichi}回` },
  { key:'riichiDealRate', grp:'リーチ', label:'リーチ時放銃率', worst:'玉砕王', better:'low', get:s=>s.riichiDealRate, fmt:v=>pct(v),
    desc:'リーチをかけた局のうち、放銃した割合です。少ない順。', sub:s=>`${s.riichiDeal}/${s.riichi}回` },

  { key:'drawRate', grp:'流局', label:'流局率', better:'high', get:s=>s.drawRate, fmt:v=>pct(v),
    desc:'参加した局のうち、流局になった割合です。', sub:s=>`${s.draws}/${s.hands}局` },
  { key:'tenpaiRate', grp:'流局', label:'流局テンパイ率', title:'テンパイ職人', worst:'ノーテン王', better:'high', get:s=>s.tenpaiRate, fmt:v=>pct(v),
    desc:'流局のうち、聴牌していた割合です(全員聴牌・全員不聴の流局も含む)。', sub:s=>`${s.tenpai}/${s.draws}回` },
  { key:'yakuman', grp:'役満', label:'役満回数', countOnly:true, poolMembers:true, favg:v=>v.toFixed(2) + '回', title:'役満王', better:'high', get:s=>s.yakuman, fmt:v=>v + '回',
    desc:'役満(数え役満を含む)をあがった回数です。多い順。', sub:s=>`${s.g}半荘` }
];
const MBY = Object.fromEntries(METRICS.map(m => [m.key, m]));
const GROUPS = ['成績', '和了・放銃', 'リーチ', '流局', '役満'];

function rankMetric(m) {
  const all = Object.values(STATS);
  const ok = s => m.get(s) != null && !Number.isNaN(m.get(s));
  const dir = m.better === 'low' ? 1 : -1;
  const cmp = (a, b) => {
    const d = (m.get(a) - m.get(b)) * dir;
    return Math.abs(d) > 1e-9 ? d : (b.g - a.g) || a.name.localeCompare(b.name, 'ja');
  };
  const elig = all.filter(s => s.g >= MIN && ok(s)).sort(cmp);
  const prov = all.filter(s => s.g < MIN && ok(s)).sort(cmp);
  let r = 0;
  const rows = elig.map((s, i) => {
    if (i === 0 || Math.abs(m.get(s) - m.get(elig[i - 1])) > 1e-9) r = i + 1;
    return { s, rank: r };
  });
  return { rows, prov };
}

function buildAll() {
  GAMES = DATA.半荘.slice().sort((a, b) => a.終了.localeCompare(b.終了));
  GBYID = Object.fromEntries(GAMES.map(g => [g.id, g]));
  MIN = (DATA.設定 && DATA.設定.最低半荘数) || 3;
  STATS = computeStats(GAMES);
  const mem = Object.values(STATS), sum = k => mem.reduce((t, s) => t + s[k], 0);
  ALLP = { name: '平均', g: sum('g'), total: sum('total'), rankSum: sum('rankSum'), busts: sum('busts'), hands: sum('hands'),
    wins: sum('wins'), tsumo: sum('tsumo'), han: sum('han'), pts: sum('pts'), mangan: sum('mangan'), deal: sum('deal'),
    dealPts: sum('dealPts'), riichi: sum('riichi'), riichiWin: sum('riichiWin'), riichiDeal: sum('riichiDeal'),
    draws: sum('draws'), tenpai: sum('tenpai'), yakuman: sum('yakuman'), yaku: [], ranks: [0, 1, 2, 3].map(i => mem.reduce((t, s) => t + s.ranks[i], 0)),
    log: [].concat(...mem.map(s => s.log)) };
  derive(ALLP);
  AVGV = {};
  for (const m of METRICS) {
    if (m.poolMembers) { const v = mem.map(s => m.get(s)).filter(x => x != null); AVGV[m.key] = v.length ? v.reduce((t, x) => t + x, 0) / v.length : null; }
    else AVGV[m.key] = m.get(ALLP);
  }
  RANKS = {}; TITLES = {}; BADS = {};
  for (const m of METRICS) {
    const R = RANKS[m.key] = rankMetric(m);
    if (m.title) for (const { s, rank } of R.rows) if (rank === 1 && !(m.countOnly && m.get(s) <= 0)) (TITLES[s.name] || (TITLES[s.name] = [])).push({ t: m.title, k: m.key });
    if (m.worst && R.rows.length >= 2) {
      const lv = m.get(R.rows[R.rows.length - 1].s);
      if (Math.abs(lv - m.get(R.rows[0].s)) > 1e-9) {
        R.worstNames = R.rows.filter(x => Math.abs(m.get(x.s) - lv) < 1e-9).map(x => x.s.name);
        R.worstNames.forEach(n => (BADS[n] || (BADS[n] = [])).push({ t: m.worst, k: m.key }));
      }
    }
  }
}

/* ---------- 対局一覧 ---------- */
function gameCard(g, me) {
  const bust = /^飛び/.test(g.終了理由 || '');
  const pls = g.順位.map((n, r) => {
    const i = g.席順.indexOf(n);
    return `<div class="pl r${r + 1}${n === me ? ' me' : ''}"><span class="rk">${r + 1}位</span><span class="nm">${esc(n)}</span><span class="sc ${sc(g.スコア[i])}">${sgn(g.スコア[i])}</span></div>`;
  }).join('');
  return `<a class="card game" href="#/game/${esc(g.id)}">
    <div class="g-top"><span class="t">${g.終了.slice(11)}</span><span class="tag">${g.局.length}局</span>${bust ? `<span class="tag bust">${esc(g.終了理由)}</span>` : ''}<span class="sp"></span><span class="muted">›</span></div>
    <div class="g-pl">${pls}</div></a>`;
}

function viewGames() {
  const me = ME();
  const mine = STATE.mine && me;
  const list = GAMES.slice().reverse().filter(g => !mine || g.席順.includes(me));
  let html = `<div class="seg" role="group" aria-label="表示する対局">
    <button data-act="mine" data-v="0" class="${mine ? '' : 'on'}">全員</button>
    <button data-act="mine" data-v="1" class="${mine ? 'on' : ''}">${me ? esc(me) + 'さんの対局' : '自分の対局'}</button></div>`;
  if (!list.length) return html + '<p class="empty">対局がありません</p>';
  let day = '';
  for (const g of list) {
    const k = g.終了.slice(0, 10);
    if (k !== day) { day = k; html += `<div class="dayhead">${mdw(k)}</div>`; }
    html += gameCard(g, me);
  }
  return html;
}

/* ---------- 対局詳細 ---------- */
function limitName(h) {
  const base = h.打点 / (h.親 === h.和了 ? 1.5 : 1);
  if (base >= 32000) return '役満';
  if (base >= 24000) return '三倍満';
  if (base >= 16000) return '倍満';
  if (base >= 12000) return '跳満';
  if (base >= 8000) return '満貫';
  return '';
}

function handHtml(g, h, run) {
  const ron = h.結果 === 'ロン';
  let res;
  if (h.結果 === '流局') {
    const t = h.聴牌;
    res = `<span class="k draw">流局</span>${t.length === 4 ? '全員聴牌' : t.length === 0 ? '全員不聴' : '聴牌 ' + t.map(esc).join('・')}`;
  } else {
    const yk = isYaku(h), lim = yk ? '' : limitName(h);
    res = `<span class="k">${h.結果}</span><b>${esc(h.和了)}</b>${ron ? ' ← ' + esc(h.放銃) : ''}　${h.翻}翻${h.翻 >= 5 ? '' : h.符 + '符'} ${h.打点}点${lim ? `<span class="lim">${lim}</span>` : ''}${yk ? `<span class="lim yk">★${esc(yakuName(h))}</span>` : ''}`;
  }
  const sub = [`${h.本場}本場`];
  if (h.リーチ.length) sub.push('リーチ ' + h.リーチ.map(esc).join('・'));
  if (h.供託取得 > 0) sub.push(`供託 +${h.供託取得}`);
  const cells = g.席順.map((n, i) => {
    const d = h.収支[i];
    const cl = h.和了 === n ? 'win' : (ron && h.放銃 === n ? 'lose' : '');
    return `<div class="hc ${cl}"><span class="n">${h.親 === n ? '<i>親</i> ' : ''}${esc(n)}${h.リーチ.includes(n) ? ' <i>立</i>' : ''}</span><span class="d ${sc(d)}">${d === 0 ? '±0' : sgn(d)}</span><span class="p">${run[i]}</span></div>`;
  }).join('');
  return `<div class="card hand"><div class="h-head"><b>${h.局}局</b><span class="muted">親 ${esc(h.親)}</span></div>
    <div class="h-res">${res}</div><div class="h-sub">${sub.join(' ・ ')}</div><div class="h-grid">${cells}</div></div>`;
}

function viewGame(id) {
  const g = GBYID[id];
  if (!g) return '<p class="empty">対局が見つかりません</p><a class="back" href="#/games">‹ 対局一覧へ</a>';
  const R = DATA.ルール, me = ME();
  const rows = g.順位.map((n, r) => {
    const i = g.席順.indexOf(n);
    const fin = g.最終持ち点[i], uma = R.ウマ[r], s = g.スコア[i];
    const diff = fin - R.返し点 + (r === 0 ? R.オカ : 0);
    return `<tr${n === me ? ' style="background:var(--hl)"' : ''}><td>${r + 1}位</td><td>${esc(n)}</td><td class="n">${fin}</td><td class="n">${sgn(diff)}</td><td class="n">${sgn(s - uma)}</td><td class="n">${sgn(uma)}</td><td class="n sc ${sc(s)}">${sgn(s)}</td></tr>`;
  }).join('');
  let run = g.席順.map(() => R.持ち点);
  const hands = g.局.map(h => { run = run.map((v, i) => v + h.収支[i]); return handHtml(g, h, run); }).join('');
  const note = g.残供託 ? `<p class="small muted">最後に場に残った供託 ${g.残供託}点は、1位(${esc(g.順位[0])})が受け取っています。</p>` : '';
  return `<a class="back" href="#/games">‹ 対局一覧</a>
    <h2>${mdw(g.終了.slice(0, 10))} ${g.終了.slice(11)} 終了 <span class="tag">第${g.番号}半荘</span></h2>
    <p class="small muted" style="margin-top:-4px">${esc(R.形式)}・${g.局.length}局・${esc(g.終了理由)}</p>
    <div class="card scroll" style="overflow-x:auto"><table class="calc"><thead><tr><th>順位</th><th>名前</th><th>持ち点</th><th>返し点引き<br>+オカ</th><th>丸め<br>(千点)</th><th>ウマ</th><th>スコア</th></tr></thead><tbody>${rows}</tbody></table></div>
    ${note}
    <h3>各局の結果</h3>${hands}`;
}

/* ---------- 成績 ---------- */
const CHARTS = [['avg', '平均スコア'], ['total', '総スコア'], ['single', '単体スコア'], ['rank', '順位']];
function chart(log, mode) {
  const W = 320, H = 160, pl = 40, pr = 10, pt = 14, pb = 22;
  const n = log.length;
  let vals, bars = false, rk = false;
  if (mode === 'total') { let c = 0; vals = [0]; log.forEach(x => { c += x.score; vals.push(c); }); }
  else if (mode === 'single') { vals = log.map(x => x.score); bars = true; }
  else if (mode === 'rank') { vals = log.map(x => x.rank); rk = true; }
  else { mode = 'avg'; let c = 0; vals = log.map((x, i) => (c += x.score) / (i + 1)); }
  const m = vals.length;
  const lo = rk ? 1 : Math.min(0, ...vals), hi = rk ? 4 : Math.max(0, ...vals), span = (hi - lo) || 1;
  const X = i => pl + (W - pl - pr) * (m === 1 ? 0.5 : i / (m - 1));
  const Y = v => rk ? pt + (H - pt - pb) * ((v - 1) / 3) : pt + (H - pt - pb) * (1 - (v - lo) / span);
  const f = v => mode === 'avg' ? sdec(v, 1) : sgn(Math.round(v));
  const t1 = v => v.toFixed(1);
  let body = '';
  if (rk) {
    for (let r = 1; r <= 4; r++) body += `<line class="grid" x1="${pl}" y1="${t1(Y(r))}" x2="${W - pr}" y2="${t1(Y(r))}"/><text x="${pl - 6}" y="${t1(Y(r) + 3.5)}" text-anchor="end">${r}位</text>`;
  } else {
    body += `<line class="axis" x1="${pl}" y1="${t1(Y(lo))}" x2="${W - pr}" y2="${t1(Y(lo))}"/><line class="zero" x1="${pl}" y1="${t1(Y(0))}" x2="${W - pr}" y2="${t1(Y(0))}"/>`
      + (hi > 0 ? `<text x="${pl - 6}" y="${t1(Y(hi) + 3.5)}" text-anchor="end">${f(hi)}</text>` : '')
      + `<text x="${pl - 6}" y="${t1(Y(0) + 3.5)}" text-anchor="end">0</text>`
      + (lo < 0 ? `<text x="${pl - 6}" y="${t1(Y(lo) + 3.5)}" text-anchor="end">${f(lo)}</text>` : '');
  }
  if (bars) {
    const bw = Math.min(22, (W - pl - pr) / m * 0.7);
    vals.forEach((v, i) => {
      const cx = pl + (W - pl - pr) * (i + 0.5) / m, y0 = Y(0), y1 = Y(v);
      body += `<rect class="bar ${v >= 0 ? 'p' : 'n'}" x="${t1(cx - bw / 2)}" y="${t1(Math.min(y0, y1))}" width="${t1(bw)}" height="${t1(Math.max(Math.abs(y1 - y0), 1))}" rx="2"/>`;
    });
  } else {
    const pts = vals.map((v, i) => `${t1(X(i))},${t1(Y(v))}`).join(' ');
    body += (m > 1 ? `<polyline class="line" points="${pts}"/>` : '')
      + vals.map((v, i) => (mode === 'total' && i === 0) ? '' : `<circle class="dot" cx="${t1(X(i))}" cy="${t1(Y(v))}" r="3"/>`).join('');
  }
  const left = mode === 'total' ? '開始' : '1半荘目';
  const right = mode === 'total' ? `${n}半荘` : `${n}半荘目`;
  body += (n === 1 && mode !== 'total')
    ? `<text x="${(pl + (W - pl - pr) / 2).toFixed(1)}" y="${H - 4}" text-anchor="middle">1半荘目</text>`
    : `<text x="${pl}" y="${H - 4}" text-anchor="start">${left}</text><text x="${W - pr}" y="${H - 4}" text-anchor="end">${right}</text>`;
  const label = (CHARTS.find(x => x[0] === mode) || CHARTS[0])[1];
  return `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="${label}の推移">${body}</svg>`;
}

const MEDAL = { 1: ['g', '#7a5200'], 2: ['s', '#46525f'], 3: ['b', '#6b3a14'] };
function medal(r) {
  const k = MEDAL[r];
  return `<svg class="medal" viewBox="0 0 40 48" width="34" height="41" role="img" aria-label="${r}位"><path d="M9 1h9.5l6.5 19h-10z" fill="#2f5fa8"/><path d="M31 1h-9.5l-6.5 19h10z" fill="#c43c3c"/><circle cx="20" cy="31" r="16" fill="url(#rim-${k[0]})"/><circle cx="20" cy="31" r="12.5" fill="url(#in-${k[0]})"/><path d="M10.5 28a10.5 10.5 0 0 1 9-8.5" fill="none" stroke="#fff" stroke-opacity=".7" stroke-width="2" stroke-linecap="round"/><text x="20" y="37.5" text-anchor="middle" font-size="17" font-weight="800" fill="${k[1]}">${r}</text></svg>`;
}

function viewStats(arg) {
  const names = Object.values(STATS).sort((a, b) => b.g - a.g || a.name.localeCompare(b.name, 'ja')).map(s => s.name);
  const me = ME();
  const name = arg && STATS[arg] ? arg : me;
  if (!name) {
    return `<h2>誰の成績を見ますか?</h2><div class="picklist">${names.map(n => `<a href="${link(n)}">${esc(n)}</a>`).join('')}</div>
      <p class="small muted" style="margin-top:12px">「設定」タブで自分の名前を選ぶと、次回からここに自分の成績が出ます。</p>`;
  }
  const s = STATS[name];
  const prov = s.g < MIN;
  const sel = `<div class="who"><select id="whoSel" aria-label="メンバーを選ぶ">${names.map(n => `<option ${n === name ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select>
    ${name !== me ? `<button class="chip" data-act="setme" data-name="${esc(name)}">これが自分</button>` : '<span class="tag">自分</span>'}</div>`;
  const tt = (TITLES[name] || []).map(x => `<a class="badge" href="#/rank/${x.k}">★${esc(x.t)}</a>`).join('') + (BADS[name] || []).map(x => `<a class="badge bad" href="#/rank/${x.k}">▼${esc(x.t)}</a>`).join('');
  const hero = `<div class="card hero"><div class="lab">平均スコア${prov ? `(暫定・${MIN}半荘未満)` : ''}</div>
    <div class="big ${sc(s.avg)}">${sdec(s.avg, 1)}</div>
    <div class="row3"><div><b>${s.g}</b><span>半荘</span></div><div><b class="${sc(s.total)}">${sgn(s.total)}</b><span>総スコア</span></div><div><b>${dec(s.avgRank, 2)}</b><span>平均順位</span></div></div>
    ${tt ? `<div class="badges">${tt}</div>` : ''}</div>`;
  const dist = `<div class="card"><div class="lab small muted">順位の分布</div><div class="dist">${s.ranks.map((c, i) => c ? `<div class="a${i + 1}" style="flex:${c}">${c / s.g >= .12 ? c : ''}</div>` : '').join('')}</div>
    <div class="dist-l">${s.ranks.map((c, i) => `<span>${i + 1}位 ${c}回</span>`).join('')}</div></div>`;
  const cm = STATE.chart;
  const trend = `<div class="card"><div class="chart-head"><span class="small muted">成績のグラフ</span><select id="chartSel" data-name="${esc(name)}" aria-label="グラフの種類">${CHARTS.map(([k, l]) => `<option value="${k}"${k === cm ? ' selected' : ''}>${l}</option>`).join('')}</select></div><div id="chartBox">${chart(s.log, cm)}</div></div>`;
  let list = '';
  for (const gr of GROUPS) {
    list += `<h3>${gr}</h3><div class="card">` + METRICS.filter(m => m.grp === gr).map(m => {
      const v = m.get(s);
      const R = RANKS[m.key];
      const row = R.rows.find(x => x.s.name === name);
      const rk = v == null ? '–' : row ? `${row.rank}位/${R.rows.length}人` : '暫定';
      return `<a class="srow" href="#/rank/${m.key}"><span>${m.label}</span><b class="${m.cls && v != null ? sc(v) : ''}">${v == null ? '–' : m.fmt(v)}</b><span class="rk${row && row.rank === 1 ? ' top' : ''}">${rk}</span></a>`;
    }).join('') + '</div>';
  }
  const recent = s.log.slice().reverse().slice(0, 10).map(x => {
    const g = GBYID[x.id];
    return `<a class="srow" href="#/game/${esc(g.id)}"><span>${md(g)} ${g.終了.slice(11)}</span><b class="${sc(x.score)}">${sgn(x.score)}</b><span class="rk">${x.rank}位</span></a>`;
  }).join('');
  const yk = s.yaku.slice().reverse().map(({ g, h }) => `<a class="srow" href="#/game/${esc(g.id)}"><span>${md(g)} ${g.終了.slice(11)}</span><b class="ykn">${esc(yakuName(h))}</b><span class="rk">${h.結果 === 'ツモ' ? 'ツモ' : 'ロン←' + esc(h.放銃)}</span></a>`).join('');
  list += `<h3>自分の役満</h3><div class="card">${yk || '<p class="empty" style="margin:6px 0">まだ役満はありません</p>'}<a class="srow" href="#/yaku"><span>役満の記録(全員分)を見る</span><span></span><span class="rk">›</span></a></div>`;
  return sel + hero + dist + trend + list + `<h3>最近の対局</h3><div class="card">${recent}</div>`;
}

/* ---------- ランキング ---------- */
function viewRank(key) {
  const m = MBY[key] || METRICS[0];
  const me = ME();
  const R = RANKS[m.key];
  const chips = GROUPS.map(gr => `<div class="gl">${gr}</div><div class="chips">${METRICS.filter(x => x.grp === gr).map(x => `<a class="chip${x.key === m.key ? ' on' : ''}" href="#/rank/${x.key}">${x.label}</a>`).join('')}</div>`).join('');
  const row = (s, rank, isProv) => {
    const best = !isProv && rank === 1 && m.title ? `<span class="tt">${m.title}</span>` : '';
    const bad = !isProv && R.worstNames && R.worstNames.includes(s.name) ? `<span class="tt bad">${m.worst}</span>` : '';
    const lead = isProv ? '<span class="rn">暫</span>' : rank <= 3 ? medal(rank) : `<span class="rn">${rank}</span>`;
    return `<a class="rrow${!isProv && rank <= 3 ? ' m' + rank : ''}${s.name === me ? ' me' : ''}" href="${link(s.name)}">${lead}<span class="nm">${esc(s.name)}${best}${bad}<small>${esc(m.sub(s))}</small></span><span class="val ${m.cls ? sc(m.get(s)) : ''}">${m.fmt(m.get(s))}</span></a>`;
  };
  const av = AVGV[m.key], dirA = m.better === 'low' ? 1 : -1;
  const items = R.rows.map(x => row(x.s, x.rank, false));
  if (av != null && R.rows.length) {
    let at = R.rows.findIndex(x => (m.get(x.s) - av) * dirA > 1e-9);
    if (at < 0) at = R.rows.length;
    items.splice(at, 0, `<div class="rrow avg"><span></span><span class="nm">平均<small>全メンバー(暫定の方を含む)</small></span><span class="val">${(m.favg || m.fmt)(av)}</span></div>`);
  }
  const main = R.rows.length ? items.join('') : '<p class="empty">対象のメンバーがいません</p>';
  const provHtml = R.prov.length ? `<h3>暫定(${MIN}半荘に満たない方)</h3><div class="card">${R.prov.map(s => row(s, 0, true)).join('')}</div>` : '';
  return `<div class="card">${chips}</div>
    <a class="card yakulink" href="#/yaku"><b>役満の記録</b><span class="muted small">全員の役満を一覧で見る</span><span class="muted">›</span></a>
    <div class="card"><h2>${m.key === 'avg' ? '総合ランキング:' : '部門別:'}${m.label}${m.title ? `<span class="title-row">称号「${m.title}」</span>` : ''}${R.worstNames ? `<span class="title-row bad">最下位「${m.worst}」</span>` : ''}</h2>
    <p class="small muted" style="margin-top:-4px">${m.desc}<br>対象は${MIN}半荘以上のメンバーです。<br>「平均」は、暫定の方も含めた全体の平均です。</p>${main}</div>${provHtml}`;
}

/* ---------- 役満の記録 ---------- */
function viewYaku() {
  const all = [];
  for (const g of GAMES) for (const h of g.局) if (isYaku(h)) all.push({ g, h });
  all.reverse();
  const cnt = Object.values(STATS).filter(s => s.yakuman > 0).sort((a, b) => b.yakuman - a.yakuman || a.name.localeCompare(b.name, 'ja'));
  const me = ME();
  const sum = cnt.length ? `<div class="card"><div class="lab small muted">役満をあがった回数</div><div class="yk-sum">${cnt.map(s => `<a class="chip" href="${link(s.name)}">${esc(s.name)} <b>${s.yakuman}回</b></a>`).join('')}</div></div>` : '';
  const items = all.map(({ g, h }) => {
    const ron = h.結果 === 'ロン';
    const dealer = h.親 === h.和了;
    return `<a class="card yk${h.和了 === me ? ' me' : ''}" href="#/game/${esc(g.id)}">
      <div class="yk-top"><span class="yk-name">★${esc(yakuName(h))}</span><span class="sp"></span><span class="muted small">${mdw(g.終了.slice(0, 10))} ${g.終了.slice(11)}終了</span></div>
      <div class="yk-who"><b>${esc(h.和了)}</b>${dealer ? ' <i class="oya">親</i>' : ''}　${ron ? 'ロン ← ' + esc(h.放銃) : 'ツモ'}</div>
      <div class="muted small">${h.局}局 ${h.本場}本場 ・ ${h.打点}点 ・ 対戦相手: ${g.席順.filter(n => n !== h.和了).map(esc).join('・')}</div></a>`;
  }).join('');
  return `<a class="back" href="#/rank">‹ ランキング</a><h2>役満の記録</h2>
    <p class="small muted" style="margin-top:-4px">これまでにあがられた役満の一覧です(新しい順)。タップすると、その対局が開きます。</p>
    ${sum}${items || '<p class="empty">まだ役満の記録がありません</p>'}`;
}

/* ---------- 情報 ---------- */
function viewInfo() {
  const names = Object.values(STATS).map(s => s.name);
  const R = DATA.ルール;
  const [y, mo, d] = (DATA.更新 || '').split('-').map(Number);
  return `<h2>情報</h2>
  <div class="card"><b>スマホでの利用手順</b>
    <p class="small muted" style="margin:2px 0 0">ホーム画面にアイコンを追加すると、アプリのようにすぐ開けます。</p>
    <h4 class="stepttl">iPhone(Safari等)</h4>
    <ol class="steps">
      <li>Safari等で、このアプリのページを開きます。</li>
      <li>画面の左上のマークをタップします。</li>
      <li>「表示を増やす」をタップします。</li>
      <li>「ホーム画面に追加」をタップします。</li>
      <li>名前(PGH麻雀部)を確認して、「追加」をタップします。</li>
      <li>ホーム画面にアイコンができます。次からはそこから開けます。</li></ol>
    <h4 class="stepttl">Android(Chrome等)</h4>
    <ol class="steps">
      <li>Chrome等で、このアプリのページを開きます。</li>
      <li>画面の右上の「︙」(縦に3つ並んだ点)をタップします。</li>
      <li>「ホーム画面に追加」(または「アプリをインストール」)をタップします。</li>
      <li>名前(PGH麻雀部)を確認して、「追加」(または「インストール」)をタップします。</li>
      <li>画面の案内に従って、ホーム画面にアイコンを置きます。次からはそこから開けます。</li></ol>
    <p class="small muted">ブラウザや機種によって、表示が少し違うことがあります。</p></div>
  <div class="card"><b>データ</b><dl class="kv" style="margin-top:6px"><dt>最終更新</dt><dd>${y}年${mo}月${d}日</dd><dt>対局数</dt><dd>${GAMES.length}半荘</dd><dt>メンバー</dt><dd>${names.length}名</dd><dt>順位表の対象</dt><dd>${MIN}半荘以上</dd></dl></div>
  <div class="card"><b>麻雀ルール</b><ul>
    <li>${esc(R.形式)}、持ち点${R.持ち点}点、返し点${R.返し点}点</li>
    <li>オカ:1位に+${R.オカ}点、ウマ:${R.ウマ.map(sgn).join(' / ')}</li>
    <li>丸め:${esc(R.丸め)}</li>
    <li>持ち点がマイナスで終了、または南4局まで</li>
    <li>南4局のあと、全員が${R.返し点}点未満のときは「西入」(サドンデス)。誰かが${R.返し点}点以上になるか、西4局まで続けます</li>
    <li>最後に残った供託は1位が取得</li></ul></div>
  <div class="card"><b>このアプリについて</b><ul>
    <li>成績はMahjong Cameraの記録を元にしています。副露(鳴き)の記録がないため、副露率は出せません。</li>
    <li>このアプリは、Yamamoto Solutions(通称Y-Sol)が開発しました。</li></ul></div>`;
}

function viewSettings() {
  const names = Object.values(STATS).sort((a, b) => a.name.localeCompare(b.name, 'ja')).map(s => s.name);
  const me = ME();
  const th = store.get('pgh.theme') || 'auto';
  const btn = (v, l) => `<button data-act="theme" data-v="${v}" class="${th === v ? 'on' : ''}">${l}</button>`;
  return `<h2>設定</h2>
  <div class="card"><b>自分の名前</b><p class="small muted" style="margin:2px 0 8px">選ぶと、対局一覧の絞り込みや「成績」タブが自分用になります。この端末にだけ保存されます。</p>
    <select class="sel" id="meSel" aria-label="自分の名前"><option value="">選択しない</option>${names.map(n => `<option ${n === me ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select></div>
  <div class="card"><b>表示モード</b><p class="small muted" style="margin:2px 0 8px">背景色や文字色を切り替えます。「端末に合わせる」は、スマホの設定に従います。</p>
    <div class="seg full" role="group" aria-label="表示モード">${btn('auto', '端末に合わせる')}${btn('light', 'ブライト')}${btn('dark', 'ダーク')}</div></div>`;
}

/* ---------- 画面切り替え ---------- */
function render() {
  let h = '';
  try { h = decodeURIComponent((location.hash || '').replace(/^#\/?/, '')); } catch (e) {}
  const parts = h.split('/');
  const tab = parts[0] || 'games', arg = parts.slice(1).join('/');
  document.querySelectorAll('.tabs a').forEach(a => a.classList.toggle('on', a.dataset.tab === (tab === 'game' ? 'games' : tab === 'yaku' ? 'rank' : tab)));
  let html;
  switch (tab) {
    case 'game': html = viewGame(arg); break;
    case 'stats': html = viewStats(arg); break;
    case 'rank': html = viewRank(arg); break;
    case 'yaku': html = viewYaku(); break;
    case 'info': html = viewInfo(); break;
    case 'settings': html = viewSettings(); break;
    default: html = viewGames();
  }
  $('#view').innerHTML = html;
}

function openPicker() {
  const names = Object.values(STATS).sort((a, b) => b.g - a.g || a.name.localeCompare(b.name, 'ja')).map(s => s.name);
  const ov = $('#overlay');
  ov.innerHTML = `<div class="sheet" role="dialog" aria-label="自分の名前を選ぶ"><h2>あなたはどなたですか?</h2>
    <p class="small muted">選ぶと、自分の対局だけの表示や個人成績がすぐ見られます。あとから「設定」で変えられます。</p>
    <div class="names">${names.map(n => `<button data-act="setme" data-name="${esc(n)}">${esc(n)}</button>`).join('')}</div>
    <button class="btn sub" data-act="skipme">選ばない</button></div>`;
  ov.hidden = false;
}
function closePicker() { $('#overlay').hidden = true; }

document.addEventListener('click', e => {
  const b = e.target.closest('[data-act]');
  if (!b) return;
  const act = b.dataset.act;
  if (act === 'mine') {
    if (b.dataset.v === '1' && !ME()) { openPicker(); return; }
    STATE.mine = b.dataset.v === '1'; store.set('pgh.mine', STATE.mine ? '1' : '0'); render();
  } else if (act === 'setme') {
    store.set('pgh.me', b.dataset.name); store.set('pgh.asked', '1'); closePicker(); render();
  } else if (act === 'skipme') {
    store.set('pgh.asked', '1'); closePicker();
  } else if (act === 'theme') {
    store.set('pgh.theme', b.dataset.v === 'auto' ? null : b.dataset.v); applyTheme(); render();
  } else if (act === 'reload') {
    location.reload();
  }
});
document.addEventListener('change', e => {
  if (e.target.id === 'whoSel') location.hash = link(e.target.value);
  else if (e.target.id === 'meSel') { store.set('pgh.me', e.target.value || null); render(); }
  else if (e.target.id === 'chartSel') {
    STATE.chart = e.target.value; store.set('pgh.chart', e.target.value);
    $('#chartBox').innerHTML = chart(STATS[e.target.dataset.name].log, STATE.chart);
  }
});
window.addEventListener('hashchange', () => { render(); window.scrollTo(0, 0); });

/* ---------- 表示モード ---------- */
function applyTheme() {
  const t = store.get('pgh.theme');
  const root = document.documentElement;
  if (t === 'light' || t === 'dark') root.setAttribute('data-theme', t); else root.removeAttribute('data-theme');
}

/* ---------- 起動 ---------- */
async function init() {
  try {
    const res = await fetch('data/games.json', { cache: 'no-cache' });
    if (!res.ok) throw new Error(res.status);
    DATA = await res.json();
    buildAll();
  } catch (e) {
    $('#view').innerHTML = '<p class="empty">データを読み込めませんでした。<br>電波の良い場所で、もう一度ひらいてください。</p><button class="btn" data-act="reload">再読み込み</button>';
    return;
  }
  const [y, m, d] = DATA.更新.split('-').map(Number);
  $('#sub').textContent = `${GAMES.length}半荘・${m}/${d}更新`;
  window.__pgh = { STATS, RANKS, METRICS, GAMES, MIN, TITLES, BADS, ALLP, AVGV };
  render();
  if (!ME() && !store.get('pgh.asked')) openPicker();
  if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
    navigator.serviceWorker.register('sw.js').catch(() => {});
  }
}
init();
})();
