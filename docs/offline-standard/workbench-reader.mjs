// CN Evidence | offline audit on 2026-12-13 | parser-only excerpt of the public docs.
// Pure local presentation helpers. No network, wallet, storage or HTML interpretation.
export const OFFERS = Object.freeze({
  'screening-standard-v1': {name:'Standard screening / 标准筛查', price:'0.29', scope:'11 Jinghai-first check dimensions, including patent, trademark, software copyright and copyright work counts; no IP records / 十一项优先鲸海检查，含专利、商标、软件著作权、作品著作权数量；不含知识产权记录；max 11 attempts; conditional ONE QCC license replacement, max 100, incomplete, max 3 QCC points / 最多调用11次；行政许可限定兜底一次、最多100条、不完整，企查查最多3积分'},
  'screening-enhanced-v1': {name:'Qualifications-enhanced screening / 资质增强筛查', price:'0.59', scope:'Standard + one QCC qualifications lookup (up to 30) + four IPR first-response lookups (up to 100 each): patents, trademarks, software copyrights, copyright works; 5 QCC checks plus possible license replacement, max 6 calls / 8 points / 标准版 + 一次企查查资质查询（最多30条）+ 四项知识产权首页查询（各最多100条）；共5项企查查检查，加可能的许可回退，最多6次调用、8积分. Counts including pending applications do not certify rights / 数量（含申请中）不证明权利成立'},
  'qcc-qualifications-v1': {name:'QCC qualifications JSON / 企查查资质 JSON', price:'0.03', scope:'ONE qualifications query, max 30 records, no analysis / 一次资质查询，最多30条，不含分析报告'}
});
const guard=(ok,label)=>{if(!ok)throw new Error(label);};
const plain=v=>v!==null&&typeof v==='object'&&!Array.isArray(v);
const count=v=>Number.isSafeInteger(v)&&v>=0?v:null;
const text=(v,max=2400)=>{guard(typeof v==='string'&&v.length<=max,'invalid_text');return v;};
export function coverageRow(label, returned, total, truncated) {
  const got=count(returned), claimed=count(total);
  return {label:text(label,200),returned:got,total:claimed,
    remaining:got!==null&&claimed!==null&&claimed>=got?claimed-got:null,
    warning:got!==null&&claimed!==null&&claimed<got?'conflicting_counts':
      truncated===true||(got!==null&&claimed!==null&&claimed>got)?'more_indicated':'completeness_unknown'};
}
export function readReport(raw) {
  guard(typeof raw==='string'&&new TextEncoder().encode(raw).length<=2100000,'report_too_large');
  const r=JSON.parse(raw);guard(plain(r),'invalid_report');
  // Reject private checkout state/credential files rather than displaying their contents.
  guard(!['recovery_token','private_key','payment_signature','authorization'].some(k=>Object.hasOwn(r,k)),'private_state_not_report');
  const sample=r.schema_version==='cn-evidence-screening-redacted-example/1';
  if(sample){
    guard(r.redacted===true&&r.internal_test===true&&r.customer_case===false&&Array.isArray(r.checks)&&r.checks.length<=64,'invalid_sample');
    return {sample:true,subject:text(r.subject_label,200),uscc:'Withheld / 已脱敏',sku:text(r.sku,100),
      when:text(r.queried_at_utc,100),decision:'Historical internal sample / 历史内部样张',
      rows:r.checks.map(c=>coverageRow(c.tool,c.returned_record_count,c.vendor_total_records,c.more_records_indicated)),
      actions:[],limitations:(r.limitations??[]).slice(0,30).map(x=>text(x))};
  }
  const isAnalysis=r.schema_version==='cn-evidence-analysis/1';
  guard(isAnalysis||r.schema_version==='cn-evidence-screening-product/1'||r.schema_version==='cn-evidence-qcc-product/1','unsupported_report_schema');
  if(!isAnalysis)guard(Object.hasOwn(OFFERS,r.sku),'unsupported_product');
  const a=isAnalysis?r:r.analysis,subject=a?.subject??r.subject;
  guard(plain(subject),'missing_subject');
  const result={sample:false,subject:text(subject.legal_name_cn,200),uscc:text(subject.uscc,100),sku:isAnalysis?'Imported analysis / 导入分析':r.sku,
    when:text(a?.cutoff??r.queried_at??'Unknown / 未知',100),decision:'Qualifications only / 仅资质数据',rows:[],actions:[],limitations:[]};
  if(a){
    guard(a.schema_version==='cn-evidence-analysis/1'&&plain(a.decision)&&['identity_blocked','insufficient_evidence','needs_review'].includes(a.decision.status),'invalid_decision');
    guard(Array.isArray(a.sources)&&a.sources.length<=900&&Array.isArray(a.decision.next_actions)&&a.decision.next_actions.length<=300,'invalid_sources');
    guard(Array.isArray(a.limitations)&&a.limitations.length<=100,'invalid_limitations');
    result.decision=a.decision.status+' — '+text(a.decision.summary);
    result.rows=a.sources.map(s=>coverageRow(text(s.label,200)+' / '+text(s.state,80),s.returned_count,s.vendor_total,s.possibly_truncated));
    result.actions=a.decision.next_actions.map(x=>text(x));result.limitations=a.limitations.map(x=>text(x));
  }
  const supplements=r.qcc_data??a?.provider_supplements??[];
  guard(Array.isArray(supplements)&&supplements.length<=30,'invalid_supplements');
  for(const q of supplements)result.rows.push(coverageRow('QCC / '+text(q.tool,100),q.returned_count,q.vendor_total_claim,null));
  guard(result.rows.length>0,'missing_coverage');
  return result;
}
