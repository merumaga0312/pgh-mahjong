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
  return (r > 0 ? '+' : '') + r.toFixed(d);
};
const WD = ['日','月','火','水','木','金','土'];
const mdw = key => { const [y, m, d] = key.split('-').map(Number); return `${m}/${d}(${WD[new Date(y, m - 1, d).getDay()]})`; };
const md = g => { const [, m, d] = g.終了.slice(0, 10).split('-').map(Number); return `${m}/${d}`; };
const link = name => `#/stats/${encodeURIComponent(name)}`;

let DATA = null, GAMES = [], GBYID = {}, STATS = {}, RANKS = {}, TITLES = {}, MIN = 3;
const STATE = { mine: store.get('pgh.mine') === '1' };
const ME = () => { const v = store.get('pgh.me'); return v && STATS[v] ? v : null; };

/* ---------- 集計 ---------- */
function computeStats(games) {
  const S = {};
  const mk = n => ({ name: n, g: 0, total: 0, ranks: [0,0,0,0], rankSum: 0, busts: 0, hands: 0, wins: 0, tsumo: 0,
    han: 0, pts: 0, mangan: 0, deal: 0, dealPts: 0, riichi: 0, riichiWin: 0, riichiDeal: 0, draws: 0, tenpai: 0, log: [] });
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
          }
          if (h.結果 === 'ロン' && h.放銃 === n) {
            s.deal++; s.dealPts += h.打点;
            if (rii) s.riichiDeal++;
          }
        }
      }
    });
  }
  for (const s of Object.values(S)) {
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
  return S;
}

const METRICS = [
  { key:'avg', grp:'成績', label:'平均スコア', title:'雀王', better:'high', get:s=>s.avg, fmt:v=>sdec(v,1), cls:true,
    desc:'1半荘ごとのスコア(ウマ・オカ込み)の平均です。多い順。', sub:s=>`${s.g}半荘` },
  { key:'total', grp:'成績', label:'総スコア', title:'稼ぎ頭', better:'high', get:s=>s.total, fmt:v=>sgn(v), cls:true,
    desc:'全半荘のスコアの合計です。多い順。', sub:s=>`${s.g}半荘` },
  { key:'avgRank', grp:'成績', label:'平均順位', title:'安定王', better:'low', get:s=>s.avgRank, fmt:v=>dec(v,2),
    desc:'半荘ごとの順位の平均です。小さいほど上位。', sub:s=>`${s.g}半荘` },
  { key:'top', grp:'成績', label:'トップ率', title:'トップ請負人', better:'high', get:s=>s.top, fmt:v=>pct(v),
    desc:'1位になった半荘の割合です。', sub:s=>`${s.ranks[0]}/${s.g}半荘` },
  { key:'renTai', grp:'成績', label:'連対率', better:'high', get:s=>s.renTai, fmt:v=>pct(v),
    desc:'1位または2位になった半荘の割合です。', sub:s=>`${s.ranks[0]+s.ranks[1]}/${s.g}半荘` },
  { key:'avoid4', grp:'成績', label:'4着回避率', title:'鉄壁', better:'high', get:s=>s.avoid4, fmt:v=>pct(v),
    desc:'4位にならなかった半荘の割合です。', sub:s=>`${s.g-s.ranks[3]}/${s.g}半荘` },
  { key:'maxScore', grp:'成績', label:'最高スコア', title:'ビッグウェーブ', better:'high', get:s=>s.maxScore, fmt:v=>sgn(v), cls:true,
    desc:'1半荘での最高スコアです。', sub:s=>`${s.g}半荘` },
  { key:'bust', grp:'成績', label:'飛び率', better:'low', get:s=>s.bust, fmt:v=>pct(v),
    desc:'持ち点がマイナスになって終わった半荘の割合です。少ない順。', sub:s=>`${s.busts}/${s.g}半荘` },

  { key:'win', grp:'和了・放銃', label:'あがり率', title:'あがり王', better:'high', get:s=>s.win, fmt:v=>pct(v),
    desc:'あがった局 ÷ 参加した局。', sub:s=>`${s.wins}/${s.hands}局` },
  { key:'tsumoRate', grp:'和了・放銃', label:'ツモ率', title:'ツモ神', better:'high', get:s=>s.tsumoRate, fmt:v=>pct(v),
    desc:'あがりのうち、ツモあがりの割合です。', sub:s=>`${s.tsumo}/${s.wins}回` },
  { key:'dealRate', grp:'和了・放銃', label:'放銃率', title:'守備の鬼', better:'low', get:s=>s.dealRate, fmt:v=>pct(v),
    desc:'ロンされた局 ÷ 参加した局。少ない順。', sub:s=>`${s.deal}/${s.hands}局` },
  { key:'avgHan', grp:'和了・放銃', label:'平均あがり翻数', better:'high', get:s=>s.avgHan, fmt:v=>dec(v,2)+'翻',
    desc:'あがった時の翻数の平均です。', sub:s=>`${s.wins}回あがり` },
  { key:'avgPts', grp:'和了・放銃', label:'平均打点', title:'高打点王', better:'high', get:s=>s.avgPts, fmt:v=>Math.round(v)+'点',
    desc:'あがり点(本場・供託を除く)の平均です。', sub:s=>`${s.wins}回あがり` },
  { key:'manganRate', grp:'和了・放銃', label:'満貫以上割合', title:'満貫ハンター', better:'high', get:s=>s.manganRate, fmt:v=>pct(v),
    desc:'あがりのうち、満貫以上の割合です。', sub:s=>`${s.mangan}/${s.wins}回` },
  { key:'dealAvgPts', grp:'和了・放銃', label:'放銃平均打点', better:'low', get:s=>s.dealAvgPts, fmt:v=>Math.round(v)+'点',
    desc:'放銃した時の、相手の打点の平均です。小さい順。', sub:s=>`${s.deal}回放銃` },

  { key:'riichiRate', grp:'リーチ', label:'リーチ率', title:'リーチ魔', better:'high', get:s=>s.riichiRate, fmt:v=>pct(v),
    desc:'リーチをかけた局 ÷ 参加した局。', sub:s=>`${s.riichi}/${s.hands}局` },
  { key:'riichiWinRate', grp:'リーチ', label:'リーチ時あがり率', title:'リーチ巧者', better:'high', get:s=>s.riichiWinRate, fmt:v=>pct(v),
    desc:'リーチをかけた局のうち、自分があがった割合です。', sub:s=>`${s.riichiWin}/${s.riichi}回` },
  { key:'riichiDealRate', grp:'リーチ', label:'リーチ時放銃率', better:'low', get:s=>s.riichiDealRate, fmt:v=>pct(v),
    desc:'リーチをかけた局のうち、放銃した割合です。少ない順。', sub:s=>`${s.riichiDeal}/${s.riichi}回` },

  { key:'drawRate', grp:'流局', label:'流局率', better:'high', get:s=>s.drawRate, fmt:v=>pct(v),
    desc:'参加した局のうち、流局になった割合です。', sub:s=>`${s.draws}/${s.hands}局` },
  { key:'tenpaiRate', grp:'流局', label:'流局テンパイ率', title:'テンパイ職人', better:'high', get:s=>s.tenpaiRate, fmt:v=>pct(v),
    desc:'流局のうち、聴牌していた割合です(全員聴牌・全員不聴の流局も含む)。', sub:s=>`${s.tenpai}/${s.draws}回` }
];
const MBY = Object.fromEntries(METRICS.map(m => [m.key, m]));
const GROUPS = ['成績', '和了・放銃', 'リーチ', '流局'];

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
  RANKS = {}; TITLES = {};
  for (const m of METRICS) {
    RANKS[m.key] = rankMetric(m);
    if (m.title) for (const { s, rank } of RANKS[m.key].rows) if (rank === 1) (TITLES[s.name] || (TITLES[s.name] = [])).push(m.title);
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
    const lim = limitName(h);
    res = `<span class="k">${h.結果}</span><b>${esc(h.和了)}</b>${ron ? ' ← ' + esc(h.放銃) : ''}　${h.翻}翻${h.符}符 ${h.打点}点${lim ? `<span class="lim">${lim}</span>` : ''}`;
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
function chart(log) {
  const W = 320, H = 150, pl = 36, pr = 10, pt = 12, pb = 20;
  const vals = [0]; let c = 0;
  log.forEach(x => { c += x.score; vals.push(c); });
  const lo = Math.min(0, ...vals), hi = Math.max(0, ...vals), span = (hi - lo) || 1;
  const X = i => pl + (W - pl - pr) * (vals.length === 1 ? 0 : i / (vals.length - 1));
  const Y = v => pt + (H - pt - pb) * (1 - (v - lo) / span);
  const pts = vals.map((v, i) => `${X(i).toFixed(1)},${Y(v).toFixed(1)}`).join(' ');
  const dots = vals.slice(1).map((v, i) => `<circle class="dot" cx="${X(i + 1).toFixed(1)}" cy="${Y(v).toFixed(1)}" r="3"/>`).join('');
  return `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="累計スコアの推移(最終 ${sgn(c)})">
    <line class="axis" x1="${pl}" y1="${Y(lo)}" x2="${W - pr}" y2="${Y(lo)}"/>
    <line class="zero" x1="${pl}" y1="${Y(0)}" x2="${W - pr}" y2="${Y(0)}"/>
    <polyline class="line" points="${pts}"/>${dots}
    <text x="${pl - 4}" y="${Y(hi) + 4}" text-anchor="end">${sgn(hi)}</text>
    <text x="${pl - 4}" y="${Y(0) + 4}" text-anchor="end">0</text>
    ${lo < 0 ? `<text x="${pl - 4}" y="${Y(lo) + 4}" text-anchor="end">${sgn(lo)}</text>` : ''}
    <text x="${pl}" y="${H - 4}" text-anchor="start">開始</text>
    <text x="${W - pr}" y="${H - 4}" text-anchor="end">${log.length}半荘</text></svg>`;
}

function viewStats(arg) {
  const names = Object.values(STATS).sort((a, b) => b.g - a.g || a.name.localeCompare(b.name, 'ja')).map(s => s.name);
  const me = ME();
  const name = arg && STATS[arg] ? arg : me;
  if (!name) {
    return `<h2>誰の成績を見ますか?</h2><div class="picklist">${names.map(n => `<a href="${link(n)}">${esc(n)}</a>`).join('')}</div>
      <p class="small muted" style="margin-top:12px">「情報」タブで自分の名前を選ぶと、次回からここに自分の成績が出ます。</p>`;
  }
  const s = STATS[name];
  const prov = s.g < MIN;
  const sel = `<div class="who"><select id="whoSel" aria-label="メンバーを選ぶ">${names.map(n => `<option ${n === name ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select>
    ${name !== me ? `<button class="chip" data-act="setme" data-name="${esc(name)}">これが自分</button>` : '<span class="tag">自分</span>'}</div>`;
  const tt = (TITLES[name] || []).map(t => `<span class="badge">★${esc(t)}</span>`).join('');
  const hero = `<div class="card hero"><div class="lab">平均スコア${prov ? `(暫定・${MIN}半荘未満)` : ''}</div>
    <div class="big ${sc(s.avg)}">${sdec(s.avg, 1)}</div>
    <div class="row3"><div><b>${s.g}</b><span>半荘</span></div><div><b class="${sc(s.total)}">${sgn(s.total)}</b><span>総スコア</span></div><div><b>${dec(s.avgRank, 2)}</b><span>平均順位</span></div></div>
    ${tt ? `<div class="badges">${tt}</div>` : ''}</div>`;
  const dist = `<div class="card"><div class="lab small muted">順位の分布</div><div class="dist">${s.ranks.map((c, i) => c ? `<div class="a${i + 1}" style="flex:${c}">${c / s.g >= .12 ? c : ''}</div>` : '').join('')}</div>
    <div class="dist-l">${s.ranks.map((c, i) => `<span>${i + 1}位 ${c}回</span>`).join('')}</div></div>`;
  const trend = `<div class="card"><div class="small muted">累計スコアの推移</div>${chart(s.log)}</div>`;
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
  return sel + hero + dist + trend + list + `<h3>最近の対局</h3><div class="card">${recent}</div>`;
}

/* ---------- ランキング ---------- */
function viewRank(key) {
  const m = MBY[key] || METRICS[0];
  const me = ME();
  const R = RANKS[m.key];
  const chips = GROUPS.map(gr => `<div class="gl">${gr}</div><div class="chips">${METRICS.filter(x => x.grp === gr).map(x => `<a class="chip${x.key === m.key ? ' on' : ''}" href="#/rank/${x.key}">${x.label}</a>`).join('')}</div>`).join('');
  const row = (s, rank, isProv) => `<a class="rrow${s.name === me ? ' me' : ''}" href="${link(s.name)}"><span class="rn${!isProv && rank <= 3 ? ' g' + rank : ''}">${isProv ? '暫' : rank}</span><span class="nm">${esc(s.name)}<small>${esc(m.sub(s))}</small></span><span class="val ${m.cls ? sc(m.get(s)) : ''}">${m.fmt(m.get(s))}</span></a>`;
  const main = R.rows.length ? R.rows.map(x => row(x.s, x.rank, false)).join('') : '<p class="empty">対象のメンバーがいません</p>';
  const provHtml = R.prov.length ? `<h3>暫定(${MIN}半荘に満たない方)</h3><div class="card">${R.prov.map(s => row(s, 0, true)).join('')}</div>` : '';
  return `<div class="card">${chips}</div>
    <div class="card"><h2>${m.key === 'avg' ? '総合ランキング:' : '部門別:'}${m.label}${m.title ? `<span class="title-row">称号「${m.title}」</span>` : ''}</h2>
    <p class="small muted" style="margin-top:-4px">${m.desc}<br>対象は${MIN}半荘以上のメンバーです。</p>${main}</div>${provHtml}`;
}

/* ---------- 情報 ---------- */
function viewInfo() {
  const names = Object.values(STATS).sort((a, b) => a.name.localeCompare(b.name, 'ja')).map(s => s.name);
  const me = ME(), R = DATA.ルール;
  const [y, mo, d] = (DATA.更新 || '').split('-').map(Number);
  return `<h2>情報</h2>
  <div class="card"><b>自分の名前</b><p class="small muted" style="margin:2px 0 8px">選ぶと、対局一覧の絞り込みや「成績」タブが自分用になります。この端末にだけ保存されます。</p>
    <select class="sel" id="meSel" aria-label="自分の名前"><option value="">選択しない</option>${names.map(n => `<option ${n === me ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select></div>
  <div class="card"><b>ルール</b><ul>
    <li>${esc(R.形式)}、持ち点${R.持ち点}点、返し点${R.返し点}点</li>
    <li>オカ:1位に+${R.オカ}点、ウマ:${R.ウマ.map(sgn).join(' / ')}</li>
    <li>丸め:${esc(R.丸め)}</li>
    <li>持ち点がマイナスで終了、または南4局まで</li>
    <li>最後に残った供託は1位が取得</li></ul></div>
  <div class="card"><b>データ</b><dl class="kv" style="margin-top:6px"><dt>最終更新</dt><dd>${y}年${mo}月${d}日</dd><dt>対局数</dt><dd>${GAMES.length}半荘</dd><dt>メンバー</dt><dd>${names.length}名</dd><dt>順位表の対象</dt><dd>${MIN}半荘以上</dd></dl></div>
  <div class="card"><b>このアプリについて</b><ul>
    <li>成績は、麻雀カメラの記録をもとにしています。</li>
    <li>副露(鳴き)の記録はないため、副露率は出していません。</li>
    <li>名前は名字のみで、メンバー全員の同意のもとで公開しています。</li>
    <li>同じ名字は同一人物として集計し、新しい名字は自動で新メンバーになります。</li></ul></div>
  <div class="card"><b>ホーム画面に追加する</b><ul>
    <li>iPhone:Safariの共有ボタン →「ホーム画面に追加」</li>
    <li>Android:Chromeのメニュー →「ホーム画面に追加」または「アプリをインストール」</li></ul></div>`;
}

/* ---------- 画面切り替え ---------- */
function render() {
  let h = '';
  try { h = decodeURIComponent((location.hash || '').replace(/^#\/?/, '')); } catch (e) {}
  const parts = h.split('/');
  const tab = parts[0] || 'games', arg = parts.slice(1).join('/');
  document.querySelectorAll('.tabs a').forEach(a => a.classList.toggle('on', a.dataset.tab === (tab === 'game' ? 'games' : tab)));
  let html;
  switch (tab) {
    case 'game': html = viewGame(arg); break;
    case 'stats': html = viewStats(arg); break;
    case 'rank': html = viewRank(arg); break;
    case 'info': html = viewInfo(); break;
    default: html = viewGames();
  }
  $('#view').innerHTML = html;
}

function openPicker() {
  const names = Object.values(STATS).sort((a, b) => b.g - a.g || a.name.localeCompare(b.name, 'ja')).map(s => s.name);
  const ov = $('#overlay');
  ov.innerHTML = `<div class="sheet" role="dialog" aria-label="自分の名前を選ぶ"><h2>あなたはどなたですか?</h2>
    <p class="small muted">選ぶと、自分の対局だけの表示や個人成績がすぐ見られます。あとから「情報」で変えられます。</p>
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
  } else if (act === 'reload') {
    location.reload();
  }
});
document.addEventListener('change', e => {
  if (e.target.id === 'whoSel') location.hash = link(e.target.value);
  else if (e.target.id === 'meSel') { store.set('pgh.me', e.target.value || null); render(); }
});
window.addEventListener('hashchange', () => { render(); window.scrollTo(0, 0); });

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
  window.__pgh = { STATS, RANKS, METRICS, GAMES, MIN };
  render();
  if (!ME() && !store.get('pgh.asked')) openPicker();
  if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
    navigator.serviceWorker.register('sw.js').catch(() => {});
  }
}
init();
})();
