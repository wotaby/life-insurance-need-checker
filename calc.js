/* life-insurance-need-checker calc.js - pure functions (UMD) */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.LifeCalc = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var DEFAULTS = {
    insured_type: 'employee', insured_age: 35, avg_std_monthly: 400000, kosei_months: 156,
    spouse_age: 33, spouse_income_annual: 800000, num_children: 2, youngest_child_age: 3,
    guarantee_years: 19, monthly_living_expense: 280000, living_ratio_after_pct: 75,
    has_danshin: true, monthly_housing_cost: 0, edu_cost_per_child: 8000000,
    funeral_emergency_cost: 2000000, current_savings: 3000000, company_death_benefit: 0,
    apply_2028_reform_view: false,
    plan_years: 20, income_ins_monthly_premium: 2800, income_ins_monthly_benefit: 150000,
    term_ins_monthly_premium: 4500, term_ins_coverage: 30000000,
    savings_ins_monthly_premium: 25000, savings_ins_coverage: 10000000,
    savings_ins_surrender_rate_pct: 103.0, has_dependent_under23: true,
    marginal_it_rate_pct: 10, nisa_annual_return_pct: 4.0
  };

  var PRESETS = {
    standard: {},
    self_employed: { insured_type: 'self_employed', insured_age: 38, spouse_age: 36, spouse_income_annual: 1000000,
      num_children: 1, youngest_child_age: 8, guarantee_years: 14, monthly_living_expense: 250000,
      monthly_housing_cost: 100000, has_danshin: false, edu_cost_per_child: 6000000, current_savings: 2000000,
      plan_years: 14, income_ins_monthly_premium: 3000, term_ins_monthly_premium: 5200, savings_ins_surrender_rate_pct: 92.0 },
    dinks: { insured_age: 32, avg_std_monthly: 450000, kosei_months: 120, spouse_age: 28, spouse_income_annual: 4000000,
      num_children: 0, youngest_child_age: 0, guarantee_years: 10, monthly_living_expense: 240000, living_ratio_after_pct: 70,
      edu_cost_per_child: 0, current_savings: 5000000, company_death_benefit: 3000000, has_dependent_under23: false,
      plan_years: 10, income_ins_monthly_premium: 2000, term_ins_monthly_premium: 3200, savings_ins_monthly_premium: 20000,
      savings_ins_surrender_rate_pct: 85.0 },
    reform2028: { insured_age: 42, avg_std_monthly: 500000, kosei_months: 240, spouse_age: 38, spouse_income_annual: 800000,
      num_children: 0, youngest_child_age: 0, guarantee_years: 20, monthly_living_expense: 250000, edu_cost_per_child: 0,
      apply_2028_reform_view: true, has_dependent_under23: false, plan_years: 20, income_ins_monthly_premium: 3500,
      term_ins_monthly_premium: 5500, savings_ins_monthly_premium: 30000, savings_ins_surrender_rate_pct: 108.0,
      marginal_it_rate_pct: 20 }
  };

  function num(v, d) {
    var n = Number(v);
    return (isFinite(n) && v !== '' && v !== null) ? n : d;
  }

  function normalize(input) {
    var p = {}, k;
    for (k in DEFAULTS) {
      if (typeof DEFAULTS[k] === 'number') p[k] = num(input && input[k], DEFAULTS[k]);
      else if (typeof DEFAULTS[k] === 'boolean') p[k] = (input && input[k] !== undefined) ? !!input[k] : DEFAULTS[k];
      else p[k] = (input && input[k]) ? input[k] : DEFAULTS[k];
    }
    if (p.insured_type !== 'self_employed') p.insured_type = 'employee';
    p.num_children = Math.min(5, Math.max(0, Math.floor(p.num_children)));
    p.guarantee_years = Math.min(35, Math.max(1, Math.floor(p.guarantee_years)));
    p.plan_years = Math.min(35, Math.max(1, Math.floor(p.plan_years)));
    ['insured_age','avg_std_monthly','kosei_months','spouse_age','spouse_income_annual','youngest_child_age',
     'monthly_living_expense','monthly_housing_cost','edu_cost_per_child','funeral_emergency_cost','current_savings',
     'company_death_benefit','income_ins_monthly_premium','income_ins_monthly_benefit','term_ins_monthly_premium',
     'term_ins_coverage','savings_ins_monthly_premium','savings_ins_coverage'].forEach(function (f) {
      if (p[f] < 0) p[f] = 0;
    });
    p.living_ratio_after_pct = Math.max(0, p.living_ratio_after_pct);
    p.savings_ins_surrender_rate_pct = Math.max(0, p.savings_ins_surrender_rate_pct);
    p.marginal_it_rate_pct = Math.max(0, p.marginal_it_rate_pct);
    return p;
  }

  // 遺族年金 (design 5.3 items 1-3)
  function survivorPension(p) {
    var r = { basic_years: 0, basic_annual: 0, basic_total: 0, kosei_annual: 0, kosei_years: 0, kosei_total: 0,
              kafu_years: 0, kafu_total: 0, total: 0, kosei_2028_5y_total: 0, kosei_2028_applicable: false };
    if (p.num_children >= 1) {
      r.basic_years = Math.min(p.guarantee_years, Math.max(0, 18 - p.youngest_child_age));
      var childAdd = (p.num_children === 1) ? 243800 : 243800 * 2 + 81300 * (p.num_children - 2);
      r.basic_annual = 847300 + childAdd;
      r.basic_total = r.basic_annual * r.basic_years;
    }
    if (p.insured_type === 'employee') {
      var eff = Math.max(300, p.kosei_months);
      // = Math.round(avg * 5.481 / 1000 * eff * 0.75) computed in exact integer arithmetic where possible
      r.kosei_annual = Math.round(p.avg_std_monthly * 5.481 / 1000 * eff * 0.75);
      var exact = (p.avg_std_monthly * 5481 * eff * 3) / 4000000;
      if (Number.isInteger(p.avg_std_monthly) && Number.isInteger(eff)) r.kosei_annual = Math.round(exact);
      r.kosei_years = (p.num_children === 0 && p.spouse_age < 30) ? Math.min(p.guarantee_years, 5) : p.guarantee_years;
      r.kosei_total = r.kosei_annual * r.kosei_years;
      if (p.apply_2028_reform_view && p.num_children === 0 && p.spouse_age < 40) {
        r.kosei_2028_applicable = true;
        r.kosei_2028_5y_total = Math.round(r.kosei_annual * 1.3) * Math.min(p.guarantee_years, 5);
      }
      if (p.num_children === 0 && p.spouse_age < 30) {
        r.kafu_years = 0;
      } else {
        var start = (p.num_children >= 1) ? Math.max(p.spouse_age + r.basic_years, 40) : Math.max(p.spouse_age, 40);
        var end = Math.min(p.spouse_age + p.guarantee_years, 65);
        r.kafu_years = Math.max(0, end - start);
      }
      r.kafu_total = 635500 * r.kafu_years;
    }
    r.total = r.basic_total + r.kosei_total + r.kafu_total;
    return r;
  }

  function requiredCoverage(p, sp) {
    var monthly_need_after = Math.round(p.monthly_living_expense * (p.living_ratio_after_pct / 100)) +
      (p.has_danshin ? 0 : p.monthly_housing_cost);
    var total_outflow = monthly_need_after * 12 * p.guarantee_years + p.edu_cost_per_child * p.num_children + p.funeral_emergency_cost;
    var total_inflow = p.spouse_income_annual * p.guarantee_years + sp.total + p.current_savings + p.company_death_benefit;
    var required = Math.max(0, total_outflow - total_inflow);
    var monthly = required > 0 ? Math.round(required / (p.guarantee_years * 12)) : 0;
    return { monthly_need_after: monthly_need_after, total_outflow: total_outflow, total_inflow: total_inflow,
             required_coverage: required, required_monthly: monthly };
  }

  // 生命保険料控除 (国税庁 No.1140)
  function deductions(ann, under23) {
    var it, rt;
    if (under23) {
      if (ann <= 30000) it = ann; else if (ann <= 60000) it = Math.round(ann * 0.5 + 15000);
      else if (ann <= 120000) it = Math.round(ann * 0.25 + 30000); else it = 60000;
    } else {
      if (ann <= 20000) it = ann; else if (ann <= 40000) it = Math.round(ann * 0.5 + 10000);
      else if (ann <= 80000) it = Math.round(ann * 0.25 + 20000); else it = 40000;
    }
    if (ann <= 12000) rt = ann; else if (ann <= 32000) rt = Math.round(ann * 0.5 + 6000);
    else if (ann <= 56000) rt = Math.round(ann * 0.25 + 14000); else rt = 28000;
    return { ded_it: it, ded_rt: rt };
  }

  function annualTaxSaving(monthlyPremium, p) {
    var ann = monthlyPremium * 12;
    var d = deductions(ann, p.has_dependent_under23);
    var saving = Math.floor(d.ded_it * (p.marginal_it_rate_pct / 100) * 1.021) + Math.floor(d.ded_rt * 0.10);
    return { annual_premium: ann, ded_it: d.ded_it, ded_rt: d.ded_rt, annual_tax_saving: saving };
  }

  function compareRoutes(p) {
    var A = annualTaxSaving(p.income_ins_monthly_premium, p);
    var B = annualTaxSaving(p.term_ins_monthly_premium, p);
    var C = annualTaxSaving(p.savings_ins_monthly_premium, p);
    var n = p.plan_years;
    var paidA = p.income_ins_monthly_premium * 12 * n, savA = A.annual_tax_saving * n;
    var paidB = p.term_ins_monthly_premium * 12 * n, savB = B.annual_tax_saving * n;
    var paidC = p.savings_ins_monthly_premium * 12 * n, savC = C.annual_tax_saving * n;
    var surrender = Math.round(paidC * (p.savings_ins_surrender_rate_pct / 100));
    var gain = surrender - paidC;
    var ichiji = gain > 500000 ? Math.floor((gain - 500000) / 2) : 0;
    var sTax = ichiji > 0 ? Math.floor(ichiji * (p.marginal_it_rate_pct / 100) * 1.021) + Math.floor(ichiji * 0.10) : 0;
    var netSurrender = surrender - sTax;
    var diffMonthly = Math.max(0, p.savings_ins_monthly_premium - p.income_ins_monthly_premium);
    var rm = p.nisa_annual_return_pct / 100 / 12, nm = n * 12;
    var nisaFv = (rm === 0) ? diffMonthly * nm : Math.round(diffMonthly * ((Math.pow(1 + rm, nm) - 1) / rm));
    var endingA = nisaFv + savA, endingC = netSurrender + savC;
    return {
      A: { total_paid: paidA, tax_saving_total: savA, net_cost: paidA - savA, annual_tax_saving: A.annual_tax_saving, ded_it: A.ded_it, ded_rt: A.ded_rt },
      B: { total_paid: paidB, tax_saving_total: savB, net_cost: paidB - savB, annual_tax_saving: B.annual_tax_saving, ded_it: B.ded_it, ded_rt: B.ded_rt },
      C: { total_paid: paidC, tax_saving_total: savC, surrender_val: surrender, gain: gain, ichiji_taxable: ichiji,
           surrender_tax: sTax, net_surrender: netSurrender, net_cost: paidC - savC - netSurrender,
           annual_tax_saving: C.annual_tax_saving, ded_it: C.ded_it, ded_rt: C.ded_rt },
      diff_monthly: diffMonthly, nisa_fv: nisaFv, ending_A_nisa: endingA, ending_C: endingC,
      advantage_A_nisa: endingA - endingC, principal_loss_C: surrender < paidC
    };
  }

  function calculate(input) {
    var p = normalize(input);
    var sp = survivorPension(p);
    var need = requiredCoverage(p, sp);
    var cmp = compareRoutes(p);
    var warnings = [];
    if (p.term_ins_coverage > need.required_coverage * 1.5 && p.term_ins_coverage > need.required_coverage + 5000000)
      warnings.push({ key: 'overcover', text: '定期保険の保険金額が試算した必要保障額を大きく上回っています（過剰保障の可能性）' });
    if (p.has_danshin && p.monthly_housing_cost > 0)
      warnings.push({ key: 'danshin', text: '団信ありの場合、万一後の住居費（ローン返済分）は必要保障額に含めていません。二重計上に注意' });
    if (cmp.principal_loss_C) warnings.push({ key: 'loss', text: '貯蓄型保険は解約返戻率が100%未満のため元本割れです' });
    else if (p.plan_years < 10) warnings.push({ key: 'loss', text: '貯蓄型保険の10年未満解約は元本割れ・NISA機会損失に注意' });
    if (p.insured_type === 'self_employed') warnings.push({ key: 'self', text: '自営業等は遺族厚生年金・中高齢寡婦加算がないため、必要保障額が大きくなりやすい' });
    if (sp.kosei_2028_applicable) warnings.push({ key: 'reform2028', text: '2028年4月施行予定の遺族厚生年金見直し（5年有期給付化）の参考試算を表示中' });
    if (p.has_dependent_under23) warnings.push({ key: 'under23', text: '令和8・9年分の23歳未満扶養親族特例（新生命保険料控除 上限6万円・2年間時限）を適用' });
    return { params: p, pension: sp, need: need, compare: cmp, warnings: warnings };
  }

  return { DEFAULTS: DEFAULTS, PRESETS: PRESETS, normalize: normalize, calculate: calculate,
           survivorPension: survivorPension, requiredCoverage: requiredCoverage, compareRoutes: compareRoutes,
           deductions: deductions };
});
