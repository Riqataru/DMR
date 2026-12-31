// Official SEID department / section code reference, as issued by MIS
// (code -> department name). Several departments carry more than one code;
// the first code listed for a name is the generator's default.

/** [code, department] in official order. Uppercase codes, deduplicated. */
const OFFICIAL: [string, string][] = [
  ['SLS', 'Sales-Marketing-Atom'],
  ['AAC', 'Admin Cabang'],
  ['SVC', 'Servis'],
  ['WMS', 'Warehouse'],
  ['LOG', 'Logistic'],
  ['AAM', 'BM-EXPAT-AGM Above'],
  ['MSW', 'Warehouse'],
  ['VCB', 'Vcube'],
  ['BPA', 'BPA'],
  ['PSG', 'Product Strategy'],
  ['ACC', 'Accounting'],
  ['FIN', 'Finance'],
  ['TAX', 'Pajak'],
  ['FAC', 'Accounting'],
  ['MIS', 'Management Information Systems'],
  ['TRVL', 'Travel'],
  ['SSH', 'Hyper Sales'],
  ['AMC', 'AC CMC'],
  ['ACP', 'AC Production'],
  ['PAC', 'PCS AC'],
  ['ACE', 'AC Engineering'],
  ['HPA', 'Hyper Admin'],
  ['SWH', 'Logistic'],
  ['HMC', 'HA CMC'],
  ['PPA', 'Promotion'],
  ['PRM', 'Promotion'],
  ['FTX', 'Pajak'],
  ['COS', 'Costing'],
  ['HPE', 'HA Production Engineer'],
  ['HDE', 'HA Design Engineer'],
  ['TDE', 'TV Design Engineer'],
  ['SPC', 'Sales Promotion'],
  ['MWH', 'Logistik'],
  ['PRC', 'Procurement'],
  ['JBR', 'Jember'],
  ['ACT', 'AC CCTV'],
  ['ADE', 'AC Design Engineer'],
  ['APE', 'AC Production Engineer'],
  ['APQ', 'AC PQA'],
  ['APR', 'AC Procurement'],
  ['AQA', 'AC PQA'],
  ['BAC', 'Branch Admin Control'],
  ['BUM', 'Building Utility Management'],
  ['CCC', 'Customer Call Center'],
  ['CS', 'Customer Service'],
  ['EXM', 'EXIM'],
  ['FBA', 'BAC'],
  ['FOC', 'Costing'],
  ['FQC', 'Final Quality Control'],
  ['GGA', 'GA'],
  ['GHR', 'HRD'],
  ['GIA', 'Internal Audit'],
  ['GIC', 'ICM'],
  ['GPC', 'General Procument'],
  ['GPE', 'General Procument'],
  ['GPR', 'General Procument'],
  ['GTR', 'Training'],
  ['HAD', 'HA Design Engineer'],
  ['HPR', 'HA Production Engineer'],
  ['HQA', 'HA PQA'],
  ['HRD', 'HRD'],
  ['HSE', 'HSE'],
  ['HVC', 'HA Video Conference'],
  ['ICM', 'ICM'],
  ['LGL', 'Legal'],
  ['NSL', 'Nittsu'],
  ['PCA', 'Purchasing AC'],
  ['PCS', 'PCS'],
  ['PSI', 'PSI'],
  ['QRC', 'QRCC'],
  ['SCM', 'SCM'],
  ['SCC', 'Service Call Center'],
  ['SQR', 'QRCC'],
  ['STD', 'STID'],
  ['SSA', 'Hyper Admin'],
  ['SSC', 'SSC'],
  ['BSG', 'Branch Strategy Group'],
  ['TMC', 'TV CMC'],
  ['TPE', 'TV Production Engineer'],
  ['TPR', 'TV Production'],
  ['TQA', 'TV PQA'],
  ['TRN', 'Training'],
  ['TVE', 'TV Engineering'],
  ['TVM', 'TV Maintenance'],
  ['WDE', 'WM Design Engineering'],
  ['WMC', 'WM CMC'],
  ['WMP', 'WM Production'],
  ['WPE', 'WM Production Engineer'],
  ['WPR', 'WM Producti'],
  ['WQA', 'WM PQA'],
  ['JBC', 'Jakarta Brnach'],
  ['MPS', 'Project Sales'],
  ['PJS', 'Project Sales'],
];

const seen = new Set<string>();

/** Department name -> official codes, first-listed code first. */
export const DEPT_CODES: Record<string, string[]> = (() => {
  const out: Record<string, string[]> = {};
  for (const [code, name] of OFFICIAL) {
    if (seen.has(code)) continue; // the sheet repeats a few codes
    seen.add(code);
    (out[name] ??= []).push(code);
  }
  return out;
})();

/** Most relevant code per department (generator default). */
export const DEPT_PRIMARY_CODE: Record<string, string> = Object.fromEntries(
  Object.entries(DEPT_CODES).map(([d, list]) => [d, list[0]]),
);

/** Every official code, for validation hints and datalists. */
export const ALL_CODES: string[] = [...new Set(Object.values(DEPT_CODES).flat())].sort();
