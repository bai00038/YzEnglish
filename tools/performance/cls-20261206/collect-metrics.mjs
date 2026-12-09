import fs from 'node:fs';
const phase=process.argv[2];
const pages=process.argv.slice(3);
const results=pages.map(page=>{
 const report=JSON.parse(fs.readFileSync(`/private/tmp/yz-cls-${page}-${phase}.json`));
 return {page,url:report.finalDisplayedUrl??report.finalUrl,fetchedAt:report.fetchTime,
   formFactor:report.configSettings.formFactor,throttlingMethod:report.configSettings.throttlingMethod,
   CLS:report.audits['cumulative-layout-shift'].numericValue,
   LCP_ms:report.audits['largest-contentful-paint'].numericValue,
   shifts:report.audits['layout-shifts']?.details?.items??[],warnings:report.runWarnings};
});
fs.writeFileSync(`tools/performance/cls-20261206/${phase}.json`,JSON.stringify(results,null,2));
console.log(JSON.stringify(results.map(({page,CLS,LCP_ms})=>({page,CLS,LCP_ms}))));
