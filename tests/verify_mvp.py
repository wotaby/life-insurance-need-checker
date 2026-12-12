# verify_mvp.py - T01-T06 (independent Python implementation vs design expected values vs calc.js via Node) + static checks
import json, math, os, re, subprocess, sys
from decimal import Decimal, ROUND_HALF_UP

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
D = dict(insured_type='employee', insured_age=35, avg_std_monthly=400000, kosei_months=156, spouse_age=33,
         spouse_income_annual=800000, num_children=2, youngest_child_age=3, guarantee_years=19,
         monthly_living_expense=280000, living_ratio_after_pct=75, has_danshin=True, monthly_housing_cost=0,
         edu_cost_per_child=8000000, funeral_emergency_cost=2000000, current_savings=3000000,
         company_death_benefit=0, apply_2028_reform_view=False, plan_years=20, income_ins_monthly_premium=2800,
         term_ins_monthly_premium=4500, savings_ins_monthly_premium=25000, savings_ins_surrender_rate_pct=103.0,
         has_dependent_under23=True, marginal_it_rate_pct=10, nisa_annual_return_pct=4.0)

def rnd(x):  # ROUND_HALF_UP on the exact decimal repr of the float
    return int(Decimal(repr(float(x))).quantize(Decimal('1'), rounding=ROUND_HALF_UP))

def kosei_annual(avg, eff):  # exact Decimal arithmetic
    return int((Decimal(avg) * Decimal('5.481') / 1000 * eff * Decimal('0.75')).quantize(Decimal('1'), rounding=ROUND_HALF_UP))

def ded(ann, u23):
    if u23:
        it = ann if ann <= 30000 else rnd(ann*0.5+15000) if ann <= 60000 else rnd(ann*0.25+30000) if ann <= 120000 else 60000
    else:
        it = ann if ann <= 20000 else rnd(ann*0.5+10000) if ann <= 40000 else rnd(ann*0.25+20000) if ann <= 80000 else 40000
    rt = ann if ann <= 12000 else rnd(ann*0.5+6000) if ann <= 32000 else rnd(ann*0.25+14000) if ann <= 56000 else 28000
    return it, rt

def saving(mp, p):
    it, rt = ded(mp*12, p['has_dependent_under23'])
    # IEEE double, same operation order as the design/JS (design expected values reflect this)
    return math.floor(it * (p['marginal_it_rate_pct']/100) * 1.021) + math.floor(rt * 0.10)

def calc(over):
    p = dict(D); p.update(over)
    g = p['guarantee_years']; nc = p['num_children']; emp = p['insured_type'] == 'employee'
    by = min(g, max(0, 18 - p['youngest_child_age'])) if nc >= 1 else 0
    ba = 847300 + (243800 if nc == 1 else 243800*2 + 81300*(nc-2)) if nc >= 1 else 0
    bt = ba * by
    kt = ka = kafu = 0; r2028 = 0
    if emp:
        ka = kosei_annual(p['avg_std_monthly'], max(300, p['kosei_months']))
        ky = min(g, 5) if (nc == 0 and p['spouse_age'] < 30) else g
        kt = ka * ky
        if p['apply_2028_reform_view'] and nc == 0 and p['spouse_age'] < 40:
            r2028 = rnd(ka*1.3) * min(g, 5)
        if nc == 0 and p['spouse_age'] < 30: kyrs = 0
        else:
            st = max(p['spouse_age'] + by, 40) if nc >= 1 else max(p['spouse_age'], 40)
            kyrs = max(0, min(p['spouse_age'] + g, 65) - st)
        kafu = 635500 * kyrs
    pen = bt + kt + kafu
    need = rnd(p['monthly_living_expense']*(p['living_ratio_after_pct']/100)) + (0 if p['has_danshin'] else p['monthly_housing_cost'])
    out = need*12*g + p['edu_cost_per_child']*nc + p['funeral_emergency_cost']
    inn = p['spouse_income_annual']*g + pen + p['current_savings'] + p['company_death_benefit']
    req = max(0, out - inn); reqm = rnd(req/(g*12)) if req > 0 else 0
    n = p['plan_years']
    sA, sB, sC = (saving(p[k], p) for k in ('income_ins_monthly_premium','term_ins_monthly_premium','savings_ins_monthly_premium'))
    pA, pB, pC = (p[k]*12*n for k in ('income_ins_monthly_premium','term_ins_monthly_premium','savings_ins_monthly_premium'))
    sur = rnd(pC * (p['savings_ins_surrender_rate_pct']/100)); gain = sur - pC
    ich = (gain - 500000)//2 if gain > 500000 else 0
    stax = (math.floor(ich*(p['marginal_it_rate_pct']/100)*1.021) + math.floor(ich*0.10)) if ich > 0 else 0
    nsur = sur - stax
    dm = max(0, p['savings_ins_monthly_premium'] - p['income_ins_monthly_premium']); rm = p['nisa_annual_return_pct']/100/12; nm = n*12
    fv = dm*nm if rm == 0 else rnd(dm*((1+rm)**nm - 1)/rm)
    eA = fv + sA*n; eC = nsur + sC*n
    return dict(pension_total=pen, required=req, required_monthly=reqm, A=pA - sA*n, B=pB - sB*n, C=pC - sC*n - nsur,
                endA=eA, endC=eC, adv=eA-eC, reform2028=r2028, surrender_tax=stax)

JS = r"""
const L=require(process.argv[1]+'/calc.js');const c=JSON.parse(require('fs').readFileSync(process.argv[2],'utf8'));
const o={};for(const k in c){const r=L.calculate(c[k].over);o[k]={pension_total:r.pension.total,required:r.need.required_coverage,required_monthly:r.need.required_monthly,A:r.compare.A.net_cost,B:r.compare.B.net_cost,C:r.compare.C.net_cost,endA:r.compare.ending_A_nisa,endC:r.compare.ending_C,adv:r.compare.advantage_A_nisa,reform2028:r.pension.kosei_2028_5y_total,surrender_tax:r.compare.C.surrender_tax,nan:JSON.stringify(r).includes('null')||JSON.stringify(r).includes('NaN')};}
console.log(JSON.stringify(o));"""

total = passed = 0
def check(name, ok):
    global total, passed
    total += 1
    if ok: passed += 1
    else: print('FAIL:', name)

cases = json.load(open(os.path.join(HERE, 'cases.json'), encoding='utf-8'))
js = json.loads(subprocess.check_output(['node', '-e', JS, ROOT, os.path.join(HERE, 'cases.json')]))
for cid, c in cases.items():
    py = calc(c['over'])
    for k, v in c['exp'].items():
        check(f'{cid} py {k} == design expected {v} (got {py[k]})', py[k] == v)
        check(f'{cid} js {k} == design expected {v} (got {js[cid][k]})', js[cid][k] == v)
        check(f'{cid} py/js agree {k}', py[k] == js[cid][k])
    check(f'{cid} js no NaN/null', not js[cid]['nan'])

def read(n): return open(os.path.join(ROOT, n), encoding='utf-8').read()
files = {n: read(n) for n in ('index.html', 'style.css', 'app.js', 'calc.js')}
allsrc = '\n'.join(files.values())
check('files exist', all(files.values()))
check('localStorage key', 'life_insurance_need_checker_v1' in files['app.js'])
check('reset button', 'btn-reset' in files['index.html'] and 'btn-reset' in files['app.js'])
check('copy buttons', 'btn-copy-memo' in files['index.html'] and 'btn-copy-check' in files['index.html'])
check('inline svg chart', '<svg' in files['app.js'])
check('comparison table', 'compare-table' in files['index.html'])
check('参考目安 badge', '参考目安（2026年12月時点）' in files['index.html'])
check('note link', 'https://note.com/wotaby' in files['index.html'])
check('amazon tag', 'tag=henachokoo09-22' in files['index.html'])
tags = set(re.findall(r'tag=([\w-]+)', allsrc)); check('only approved amazon tag', tags == {'henachokoo09-22'})
for bad in ('a8.net', 'a8sns', 'twitter.com', 'x.com/', 'hatena', 'はてな', 'henachokoo.', 'fetch(', 'XMLHttpRequest', '.env'):
    check(f'forbidden absent: {bad}', bad.lower() not in allsrc.lower())
ext = [u for u in re.findall(r'(?:src|href)="(https?://[^"]+)"', files['index.html'])]
check('external links only note/amazon', all(u.startswith(('https://note.com/wotaby', 'https://www.amazon.co.jp/s?')) for u in ext))
check('no external scripts/styles', not re.search(r'<script[^>]+src="http|<link[^>]+href="http', files['index.html']))
for s in ('日本年金機構', '厚生労働省', '国税庁', '免責', '保証するものではありません'):
    check(f'source/disclaimer: {s}', s in files['index.html'])
for const in ('847300', '243800', '81300', '635500', '5.481'):
    check(f'constant {const}', const in files['calc.js'])
check('under23 special 60000', '60000' in files['calc.js'])
check('viewport meta', 'name="viewport"' in files['index.html'])

print(f'{passed}/{total} PASS')
if passed == total: print('ALL PASS'); sys.exit(0)
sys.exit(1)
