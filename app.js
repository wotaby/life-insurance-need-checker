(function () {
  'use strict';
  var KEY = 'life_insurance_need_checker_v1';
  var C = window.LifeCalc;
  var form = document.getElementById('form');
  var yen = function (n) { return (n < 0 ? '-' : '') + Math.abs(Math.round(n)).toLocaleString('ja-JP') + '円'; };
  var esc = function (s) { return String(s).replace(/[&<>"]/g, function (c) { return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]; }); };
  var last = null;

  function safeGet() { try { return JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) { return null; } }
  function safeSet(v) { try { localStorage.setItem(KEY, JSON.stringify(v)); } catch (e) {} }
  function safeDel() { try { localStorage.removeItem(KEY); } catch (e) {} }

  function writeForm(vals) {
    Array.prototype.forEach.call(form.elements, function (el) {
      if (!el.name || !(el.name in vals)) return;
      if (el.type === 'checkbox') el.checked = !!vals[el.name]; else el.value = String(vals[el.name]);
    });
  }
  function readForm() {
    var v = {};
    Array.prototype.forEach.call(form.elements, function (el) {
      if (!el.name) return;
      if (el.type === 'checkbox') v[el.name] = el.checked;
      else if (el.type === 'number') v[el.name] = el.value === '' ? undefined : Number(el.value);
      else v[el.name] = el.value;
    });
    if (v.marginal_it_rate_pct !== undefined) v.marginal_it_rate_pct = Number(v.marginal_it_rate_pct);
    return v;
  }

  function sumCard(k, v, cls) { return '<div class="sum"><div class="k">' + esc(k) + '</div><div class="v ' + (cls || '') + '">' + esc(v) + '</div></div>'; }
  function row(cells, head) { return '<tr>' + cells.map(function (c, i) { return (head || false ? '<th>' : '<td>') + esc(c) + (head ? '</th>' : '</td>'); }).join('') + '</tr>'; }

  function chartSvg(a, c) {
    var max = Math.max(Math.abs(a), Math.abs(c), 1), W = 600, H = 190, base = 150, scale = 110 / max;
    var ha = Math.max(1, Math.abs(a) * scale), hc = Math.max(1, Math.abs(c) * scale);
    function bar(x, val, h, color, label) {
      var y = val >= 0 ? base - h : base;
      return '<rect x="' + x + '" y="' + y + '" width="120" height="' + h + '" fill="' + color + '" rx="4"></rect>' +
        '<text x="' + (x + 60) + '" y="' + (val >= 0 ? y - 6 : y + h + 14) + '" text-anchor="middle" font-size="13" fill="#1b2433">' + esc(yen(val)) + '</text>' +
        '<text x="' + (x + 60) + '" y="' + (H - 6) + '" text-anchor="middle" font-size="12" fill="#5a6578">' + esc(label) + '</text>';
    }
    return '<svg viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="ルートA（収入保障＋NISA）とルートC（貯蓄型）の最終純資産比較">' +
      '<line x1="20" y1="' + base + '" x2="' + (W - 20) + '" y2="' + base + '" stroke="#dbe1ec"></line>' +
      bar(120, a, ha, '#1f4fa8', 'A 収入保障＋NISA') + bar(360, c, hc, '#8a96ad', 'C 貯蓄型') + '</svg>';
  }

  function memo(r) {
    var p = r.params, n = r.need, s = r.pension, m = r.compare;
    return ['【生命保険 見直しシミュレーションメモ】（参考目安・2026年12月時点）',
      '■ 前提: ' + (p.insured_type === 'employee' ? '会社員・公務員' : '自営業等') + ' / 配偶者' + p.spouse_age + '歳 / 子' + p.num_children + '人 / 保障期間' + p.guarantee_years + '年 / 団信' + (p.has_danshin ? 'あり' : 'なし'),
      '■ 公的遺族年金 合計見込額: ' + yen(s.total) + '（基礎 ' + yen(s.basic_total) + ' / 厚生 ' + yen(s.kosei_total) + ' / 中高齢寡婦加算 ' + yen(s.kafu_total) + '）',
      '■ 真の必要保障額: ' + yen(n.required_coverage) + '（月換算 ' + yen(n.required_monthly) + '）',
      '■ 3ルート実質コスト（' + p.plan_years + '年）: A収入保障 ' + yen(m.A.net_cost) + ' / B定期 ' + yen(m.B.net_cost) + ' / C貯蓄型 ' + yen(m.C.net_cost),
      '■ 最終純資産: A+NISA ' + yen(m.ending_A_nisa) + ' vs C ' + yen(m.ending_C) + '（差 ' + yen(m.advantage_A_nisa) + '）',
      '■ 年間生命保険料控除による節税額（A）: ' + yen(m.A.annual_tax_saving),
      '※ 概算です。正確な金額はねんきんネット・年金事務所・税務署・保険会社でご確認ください。'].join('\n');
  }
  function checklist(r) {
    var l = ['【生命保険 見直しチェックリスト】',
      '□ ねんきんネットで遺族年金の見込額を確認した',
      '□ 住宅ローンの団信の有無・保障内容を確認した（団信ありなら住居費を二重に保障しない）',
      '□ 必要保障額（' + yen(r.need.required_coverage) + '）と現在の死亡保障額を比較した',
      '□ 定額の定期保険より収入保障保険（逓減型）で足りないか検討した',
      '□ 貯蓄型保険の解約返戻率・10年未満解約の元本割れリスクを確認した',
      '□ 生命保険料控除の上限（新契約：一般 最大4万円、23歳未満扶養ありの令和8・9年分特例は最大6万円）を確認した',
      '□ 差額を新NISAで運用する場合のリスク（元本割れ）を理解した'];
    r.warnings.forEach(function (w) { l.push('⚠ ' + w.text); });
    return l.join('\n');
  }

  function render() {
    var r = C.calculate(readForm());
    last = r;
    var s = r.pension, n = r.need, m = r.compare, p = r.params;
    document.getElementById('summary').innerHTML =
      sumCard('公的遺族年金 合計受取見込額', yen(s.total)) +
      sumCard('真の必要保障額（月換算目安）', yen(n.required_coverage) + '（月 ' + yen(n.required_monthly) + '）', n.required_coverage === 0 ? 'good' : '') +
      sumCard('ルートA（収入保障＋NISA）vs ルートC（貯蓄型）最終純資産差', (m.advantage_A_nisa >= 0 ? 'A有利 +' : 'C有利 ') + yen(m.advantage_A_nisa), m.advantage_A_nisa >= 0 ? 'good' : '') +
      sumCard('年間生命保険料控除 節税額（ルートA）', yen(m.A.annual_tax_saving));
    document.getElementById('warnings').innerHTML = r.warnings.map(function (w) { return '<li>' + esc(w.text) + '</li>'; }).join('');
    var pt = row(['項目', '金額・年数'], true) +
      row(['遺族基礎年金（年額×' + s.basic_years + '年）', yen(s.basic_annual) + ' × ' + s.basic_years + ' = ' + yen(s.basic_total)]) +
      row(['遺族厚生年金（年額×' + s.kosei_years + '年）', yen(s.kosei_annual) + ' × ' + s.kosei_years + ' = ' + yen(s.kosei_total)]) +
      row(['中高齢寡婦加算（' + s.kafu_years + '年）', yen(s.kafu_total)]) +
      row(['合計', yen(s.total)]) +
      row(['総支出（万一後）', yen(n.total_outflow)]) + row(['総収入（年金・就労・資産等）', yen(n.total_inflow)]);
    if (s.kosei_2028_applicable) pt += row(['【参考】2028年改正 5年有期（有期給付加算1.3倍）', yen(s.kosei_2028_5y_total)]);
    document.getElementById('pension-table').innerHTML = pt;
    document.getElementById('compare-table').innerHTML =
      row(['項目', 'A 収入保障', 'B 定期', 'C 貯蓄型'], true) +
      row(['払込総額（' + p.plan_years + '年）', yen(m.A.total_paid), yen(m.B.total_paid), yen(m.C.total_paid)]) +
      row(['節税額累計', yen(m.A.tax_saving_total), yen(m.B.tax_saving_total), yen(m.C.tax_saving_total)]) +
      row(['解約返戻金（税引後）', '—', '—', yen(m.C.net_surrender)]) +
      row(['一時所得課税額', '—', '—', yen(m.C.surrender_tax)]) +
      row(['実質コスト', yen(m.A.net_cost), yen(m.B.net_cost), yen(m.C.net_cost)]) +
      row(['差額NISA積立 終価', yen(m.nisa_fv), '—', '—']) +
      row(['最終純資産', yen(m.ending_A_nisa), '—', yen(m.ending_C)]);
    document.getElementById('chart').innerHTML = chartSvg(m.ending_A_nisa, m.ending_C);
    safeSet(readForm());
  }

  function status(t) { var e = document.getElementById('copy-status'); e.textContent = t; }
  function copy(text) {
    function fallback() {
      var ta = document.createElement('textarea'); ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0';
      document.body.appendChild(ta); ta.select(); var ok = false;
      try { ok = document.execCommand('copy'); } catch (e) {}
      document.body.removeChild(ta); status(ok ? 'コピーしました' : 'コピーに失敗しました'); window.__lastCopy = text;
    }
    window.__lastCopy = text;
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(function () { status('コピーしました'); }, fallback);
    } else fallback();
  }

  var saved = safeGet();
  writeForm(Object.assign({}, C.DEFAULTS, saved || {}));
  form.addEventListener('input', render);
  form.addEventListener('change', render);
  Array.prototype.forEach.call(document.querySelectorAll('[data-preset]'), function (b) {
    b.addEventListener('click', function () { writeForm(Object.assign({}, C.DEFAULTS, C.PRESETS[b.getAttribute('data-preset')] || {})); render(); });
  });
  document.getElementById('btn-reset').addEventListener('click', function () { safeDel(); writeForm(C.DEFAULTS); render(); status('初期値に戻しました'); });
  document.getElementById('btn-copy-memo').addEventListener('click', function () { copy(memo(last)); });
  document.getElementById('btn-copy-check').addEventListener('click', function () { copy(checklist(last)); });
  render();
})();
