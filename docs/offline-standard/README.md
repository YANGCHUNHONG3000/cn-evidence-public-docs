# CN Evidence | Offline integration example

Run `node check.mjs` with Node.js 20 or later. Everything runs locally. No network, wallet or third-party packages are needed.

- standard-synthetic.json is an invented Standard response for local parser checks. Its entity, IDs, data, usage and time are fictional. Never submit these fields to a live service.
- standard-catalog-fields.json is a frozen subset of the public catalog for this example. Do not reuse it to purchase.
- The ten checks include one partial shareholder page with five of eight illustrative rows. Empty pages do not rule out risk.
- A production checkout, fallback, payment, settlement or report cannot be validated by this exercise. The workbench reads the synthetic API shape as a local file. Keep the synthetic marker visible.

Parser excerpts from CN Evidence public documentation, 2026-12-13, limited to validation and local reading. Checkout and network functions omitted.
https://github.com/YANGCHUNHONG3000/cn-evidence-public-docs
https://creativecommons.org/licenses/by/4.0/

离线合成示例。全为合成数据，不代表真实企业、交易或报告。解压后运行 `node check.mjs`，检查十项解析、股东页不完整提示和错误主体拒绝。请勿将样例用于生产查询。
