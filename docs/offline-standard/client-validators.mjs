// CN Evidence | offline audit on 2026-12-13 | parser-only excerpt of the public docs.
import {createHash} from 'node:crypto';
import {isDeepStrictEqual as equal} from 'node:util';
const SKU='screening-standard-v1';
const TOOLS = ['v3_company_detail','v3_operation_exception','v3_administrative_penalty',
  'v3_shareholder_list','v3_industrial_change','v3_license_list','v3_tax_credit',
  'v3_tax_overdue','v3_court_trial_list','v3_law_list'];
const TOOLS_V3 = [...TOOLS, 'v3_intellectual_count'];
const CURRENT_VERSION = 'screening-ip-20261214-v1';
const guard = (ok, label) => { if (!ok) throw new Error(label); };
const hash = text => createHash('sha256').update(text).digest('hex');
const sorted = value => Array.isArray(value) ? value.map(sorted) : value && typeof value === 'object'
  ? Object.fromEntries(Object.keys(value).sort().map(k => [k, sorted(value[k])])) : value;
const canonical = value => JSON.stringify(sorted(value));
const normalize = s => typeof s === 'string' ? s.replaceAll('（','(').replaceAll('）',')').trim() : '';
const digestShape = s => typeof s === 'string' && /^[a-f0-9]{64}$/.test(s);

export function validateProduct(p) {
  const legacyFallback = p?.version === 'screening-license-fallback-20261013-v1';
  const current = p?.version === CURRENT_VERSION;
  const fallback = legacyFallback || p?.version === 'screening-license-gap-20261213-v2' || current;
  guard(p?.sku === SKU && (fallback || p.version === 'screening-20261012-v1') && digestShape(p.contract), 'product_identity');
  guard(p.price_atomic === 290000 && p.price_usdc === '0.290000' && p.currency === 'USDC' && p.network === 'eip155:8453', 'product_price');
  const expectedTools = current ? TOOLS_V3 : TOOLS;
  guard(Array.isArray(p.checks) && equal(p.checks.map(c => c.tool), expectedTools) && p.checks.every(c => digestShape(c.contract)), 'product_checklist');
  guard(p.max_jinghai_calls === (current ? 11 : 10) && p.max_jinghai_points === (current ? 11 : 10) && p.max_qcc_points === (fallback ? 3 : 0) && p.retention_hours === 24, 'product_limits');
  guard(equal(p.formats, ['json','zh-CN','en']) && p.recovery_token_required === true, 'product_delivery');
  for (const key of ['automatic_retry','automatic_paging','partial_report_charged','complete_due_diligence','human_review_included']) guard(p[key] === false, 'product_boundary');
  guard(p.qcc_automatic_fallback === fallback, 'product_fallback');
  if (fallback) guard(equal(p.fallback_checks, [{primary_tool:'v3_license_list',provider:'qcc',server:'operation',tool:'get_administrative_license',points:3,max_records:100,trigger:legacyFallback ? 'primary_transport_failure_or_open_circuit' : 'primary_transport_failure_or_open_circuit_or_incomplete_license_v1',max_attempts:1,result_profile:'qcc_administrative_license_normalized_v1',coverage:'partial_records_completeness_unestablished'}]), 'product_fallback_scope');
  return p;
}

export function validateReport(r, p, company) {
  validateProduct(p);
  guard(r?.schema_version === 'cn-evidence-screening-product/1' && r.sku === SKU && r.contract === p.contract && r.price_usdc === '0.290000', 'report_product');
  const current = p.version === CURRENT_VERSION, expectedTools = current ? TOOLS_V3 : TOOLS;
  guard(digestShape(r.request_id) && equal(r.checklist, expectedTools) && r.data?.length === expectedTools.length, 'report_checklist');
  const failed = r.data[5]?.response?.failure;
  const incompleteGap = (current || p.version === 'screening-license-gap-20261213-v2') && failed === 'primary_incomplete_license_v1';
  const fallback = p.qcc_automatic_fallback && (['primary_transport_failed_or_uncertain','primary_circuit_open_not_dispatched'].includes(failed) || incompleteGap);
  const jhCalls = (current ? 11 : 10) - (failed === 'primary_circuit_open_not_dispatched' ? 1 : 0);
  guard(r.usage?.upstream_attempts === jhCalls+(fallback ? 1 : 0) && r.usage?.qcc_calls === (fallback ? 1 : 0), 'report_usage');
  if (fallback) {
    const s=r.qcc_data?.[0], fields=['决定文书/许可编号','决定文书/许可证名称','许可状态','有效期自','有效期至','许可机关'];
    guard(r.qcc_data?.length===1 && equal(r.analysis.provider_supplements,r.qcc_data) && s.provider==='qcc' && s.tool==='get_administrative_license' && s.server==='operation' && s.topic==='licenses', 'fallback_source');
    guard(s.state==='records_returned' && s.freshness==='within_window' && ['legal_name_matched','legal_name_and_returned_uscc'].includes(s.identity_binding) && equal(s.subject,r.analysis.subject), 'fallback_identity');
    guard(digestShape(s.input_sha256) && s.id==='QCC-'+s.input_sha256.slice(0,20) && s.primary_gaps_closed===false && s.independent_corroboration===false && s.safety_conclusion===null, 'fallback_evidence');
    guard(s.coverage==='partial_records_completeness_unestablished' && Array.isArray(s.observations?.records) && s.observations.records.length>=1 && s.observations.records.length<=100 && s.returned_count===s.observations.records.length, 'fallback_records');
    guard(s.vendor_total_claim===null || Number.isInteger(s.vendor_total_claim) && s.vendor_total_claim>=s.returned_count, 'fallback_total');
    guard(s.observations.records.every(row=>Object.keys(row).every(k=>fields.includes(k) && typeof row[k]==='string' && row[k].length<=400) && ['决定文书/许可编号','决定文书/许可证名称','许可机关'].every(k=>row[k])), 'fallback_fields');
    guard(equal(r.coverage.fallback_checks,[{primary_tool:'v3_license_list',provider:'qcc',tool:'operation/get_administrative_license',source_id:s.id,scope:'partial_records_completeness_unestablished'}]) && r.usage.reserved_qcc_points===3 && r.usage.jinghai_calls===jhCalls, 'fallback_accounting');
  } else guard(!failed && !r.qcc_data?.length && !r.analysis.provider_supplements?.length, 'unexpected_fallback');
  guard(normalize(r.analysis?.subject?.legal_name_cn) === normalize(company) && normalize(company), 'report_subject');
  guard(r.coverage?.all_contracted_checks_returned === true && r.coverage?.complete_due_diligence === false, 'report_coverage');
  guard(typeof r.analysis?.decision?.status === 'string' && r.analysis.decision.status !== 'identity_blocked', 'report_decision');
  let identity;
  for (let i = 0; i < expectedTools.length; i++) {
    const entry = r.data[i], reply = entry.response, plan = p.checks[i];
    guard(reply?.tool === plan.tool && reply.contract === plan.contract, 'report_tool_contract');
    guard(reply.request_id === hash(canonical({parent:r.request_id,sku:SKU,contract:p.contract,tool:plan.tool})), 'report_child_operation');
    if (i===5 && fallback) {
      guard(equal(entry.arguments,{company_id:identity.id}) && equal(reply.result,{isError:true,content:[]}) && reply.usage?.upstream_attempts===jhCalls-(expectedTools.length-1), 'fallback_primary_failure');
      continue;
    }
    const raw = reply.result, copies = [];
    guard(raw && typeof raw === 'object' && (raw.isError === undefined || raw.isError === false), 'report_business_error');
    if (raw.structuredContent !== undefined) copies.push(raw.structuredContent);
    guard(raw.content === undefined || Array.isArray(raw.content), 'report_content');
    for (const c of raw.content ?? []) { guard(c?.type === 'text' && typeof c.text === 'string', 'report_content'); copies.push(JSON.parse(c.text)); }
    guard(copies.length && copies.every(c => equal(c, copies[0])), 'report_conflicting_copies');
    const b = copies[0], data = b?.data;
    guard(b?.status === 200 && b.success === true && data && typeof data === 'object', 'report_business_shape');
    if (i === 0) {
      guard(normalize(data.companyName) === normalize(company) && /^[0-9A-HJ-NPQRTUWXY]{18}$/.test(data.creditNumber ?? '') && data.creditNumber === r.analysis.subject.uscc, 'registration_identity');
      guard(typeof data.id === 'string' && data.id.trim(), 'registration_id'); identity = data;
      guard(equal(entry.arguments, {company_name:company}), 'report_arguments');
    } else if (current && i === 10) {
      guard(equal(entry.arguments, {company_id:identity.id}), 'report_arguments');
      const fields = ['patentNum','trademarkNum','softwareNum','workNum'];
      guard(Object.keys(data).length === 5 && [...fields, 'total'].every(k => data[k] === null ||
        Number.isSafeInteger(data[k]) && data[k] >= 0 && data[k] <= 1e12) &&
        fields.some(k => data[k] !== null), 'intellectual_count_shape');
      const ip = r.analysis.intellectual_property;
      const src = r.analysis.sources?.find(s => s.module === plan.tool);
      guard(src?.state === 'ok' && src.identity_binding === 'request_bound' && src.provider === 'jinghai' &&
        src.freshness === 'within_window' && !!src.id && !!src.queried_at &&
        ip?.tool === plan.tool && ip.provider === src.provider && ip.source_id === src.id &&
        ip.queried_at === src.queried_at && ip.dataset_updated_at === null && ip.scope === 'reported_counts_only' &&
        ip.rights_verified === false && ip.complete_history === false && equal(ip.counts, data) &&
        r.analysis.ip_overview_sha256 === hash(canonical(ip)), 'intellectual_count_binding');
    } else {
      guard(equal(entry.arguments, {company_id:identity.id}), 'report_arguments');
      guard(data.pageIndex === 1 && Number.isInteger(data.pageSize) && data.pageSize >= 1 && data.pageSize <= 5 && Array.isArray(data.records) && data.records.length <= data.pageSize, 'report_first_page');
    }
  }
  const sources = r.analysis.sources;
  guard(Array.isArray(sources) && sources.length === expectedTools.length && expectedTools.every(tool => sources.filter(s => s.module === tool).length === 1), 'report_sources');
  guard(sources.every(s => fallback && s.module==='v3_license_list' ? s.state==='unavailable' : ['ok','no_records'].includes(s.state) && ['matched','request_bound'].includes(s.identity_binding)), 'report_source_state');
  return r;
}
