// Uji browser lokal terisolasi. Tidak memakai profil pengguna atau koneksi Supabase.
import { build } from 'esbuild';
import { mkdtempSync,writeFileSync,existsSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import assert from 'node:assert/strict';
const browser=process.env.CHROME_BIN||'C:/Program Files/Google/Chrome/Application/chrome.exe';
assert.ok(existsSync(browser),'Set CHROME_BIN');
const dir=mkdtempSync(join(tmpdir(),'hris-ssu-check-'));
const script=String.raw`
import {createRoot} from 'react-dom/client';
import {flushSync} from 'react-dom';
import {ThemeProvider,createTheme} from '@mui/material';
import {Appendix,IndividualNotice} from './src/sections/hris/ssu-documents.jsx';
import {ReviewReminder,Consultation} from './src/sections/hris/ssu-governance.jsx';
import {PolicyBoard} from './src/sections/hris/ssu-policy.jsx';
import StaffingAccessSettings from './src/sections/hris/staffing-access-settings.jsx';
import {WageEditor} from './src/sections/hris/wage-scale-dialogs.jsx';
import {simulationParameters} from './tests/hris/ssu-fixture.js';
import {SalaryDialog} from './src/sections/hris/ssu-salary-dialog.jsx';
import {SalaryApproval} from './src/sections/hris/ssu-approval.jsx';
const root=createRoot(document.getElementById('root'));
const theme=createTheme();
const mount=x=>flushSync(()=>root.render(<ThemeProvider theme={theme}>{x}</ThemeProvider>));
const wait=()=>new Promise(r=>setTimeout(r,400));
const check=(value,text)=>{if(!value)throw Error(text)};
const has=text=>document.body.textContent.includes(text);
const click=text=>{const button=[...document.querySelectorAll('button')].find(b=>b.textContent.includes(text));check(button,text);button.click()};
async function run(){
 const policy={jobs:{j:'Guru'},name:'Kebijakan Uji',version:1,effective:'2026-01-01',revision:2,config:{parameters:{bounds:[200,500],umk:[101,102,103,104],unit:1,gap:10,width:40,factors:[{w:100}],limit:5,step:2,interval:1},evaluations:{j:[3]}}};
 mount(<Appendix item={policy}/>);click('Cetak lampiran');await wait();
 const page=()=>document.querySelector('article');
 check(page()?.querySelectorAll('table').length===5 && has('Guru') && has('G2'),'Lampiran');
 mount(<IndividualNotice employee="A" branch="B"/>);click('Surat pribadi');await wait();
 check(page()?.querySelectorAll('table').length===1 && has('Penerima Uji') && !has('Guru'),'Surat');
 mount(<ReviewReminder item={{reviewOn:'2000-01-01',version:1}}/>);check(has('lewat jatuh tempo'),'Reminder');
 const staff=[
  {employeeId:'a',name:'Rini Uji',branches:['Cabang A']},
  {employeeId:'b',name:'Rini Uji',branches:['Cabang B']},
  {employeeId:'c',name:'Budi Uji',branches:['Cabang C']},
 ];
 let consultation;
 const submit=async(id,name,revision,data)=>{consultation=data;return false};
 mount(<Consultation scenario={{name:'Simulasi',revision:1}} staff={staff} submit={submit}/>);await wait();
 check(document.querySelectorAll('form [required]').length>=6,'Form konsultasi');
 const type=(field,value)=>{
  Object.getOwnPropertyDescriptor(Object.getPrototypeOf(field),'value').set.call(field,value);
  field.dispatchEvent(new Event('input',{bubbles:true}));
 };
 const representative=document.querySelector('form input[role=combobox]');
 representative.focus();type(representative,'rini');await wait();
 const options=document.querySelectorAll('[role=option]');
 check(options.length===2&&options[1].textContent.includes('Cabang B'),'Pencarian nama dan cabang');
 options[1].click();await wait();
 check(representative.value==='Rini Uji','Pilihan pegawai');
 const dates=document.querySelectorAll('form input[type=date]');
 type(dates[0],'2020-01-01');type(dates[1],'2099-01-01');
 for(const field of document.querySelectorAll('form textarea[required],form input[type=text]:not([role=combobox])'))type(field,'Uji');
 click('Ajukan ke Direktur');await wait();
 check(consultation?.representative==='Rini Uji','Hanya nama yang dikirim');
 document.querySelector('button[aria-label="Hapus nama"]').click();await wait();
 check(representative.validity.valueMissing,'Nama tetap wajib');
 type(representative,'Perwakilan eksternal');representative.blur();await wait();
 click('Ajukan ke Direktur');await wait();
 check(consultation?.representative==='Perwakilan eksternal','Nama manual');
 const params={...simulationParameters('2026-01-01'),source:{regions:true}};
 let saved;
 const editor=manage=><WageEditor key={String(manage)} d={params} editor={{type:'parameters'}} canManage={manage} save={(d,rows)=>{saved=rows;}} onClose={()=>{}}/>;
 mount(editor(false));await wait();check(!has('Tetapkan UMK resmi'),'Pratinjau');
 mount(editor(true));await wait();check(has('Tetapkan UMK resmi')&&has('Koreksi UMK resmi'),'Edit parameter');
 click('Pakai UMK resmi');await wait();
 const boxes=document.querySelectorAll('input[type=checkbox]');
 check(boxes.length===4,'UMK per wilayah');
 boxes[1].click();await wait();
 const source=document.querySelector('input[maxlength="500"]');
 Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(source,'SK uji');
 source.dispatchEvent(new Event('input',{bubbles:true}));await wait();
 window.confirm=()=>true;
 click('Simpan ke HRIS');await wait();
 check(saved?.length===1&&saved[0].region==='Kab. Sukabumi'&&saved[0].source==='SK uji','Satu input UMK resmi');
 mount(<SalaryDialog person={{employeeId:'A',name:'Uji',salaryBranches:[{id:'B',name:'Wilayah'}]}} date="2026-01-01"/>);await wait();
 click('Periksa rekomendasi');await wait();
 check(has('Minimum 2026') && has('Pengajuan menunggu') && !has('Dasar verifikasi tunjangan tetap'),'Validasi gaji');
 const request={...policy,id:'req',mine:true,status:'submitted',submitted:'2026-01-01',
  reviewOn:'2099-01-01',consultation,config:{parameters:params,evaluations:{j:[3,3,3,3,3]}}};
 window.board={canDecide:true,canManage:true,governance:true,requests:[request]};
 mount(<PolicyBoard/>);await wait();
 check(has('Rincian')&&!has('Tinjau')&&has('Usulan Anda'),'Tanpa pengecualian');
 window.board={...window.board,canSelfApprove:true};
 click('Muat ulang');await wait();click('Tinjau');await wait();
 const approve=[...document.querySelectorAll('button')].find(b=>b.textContent==='Sahkan usulan sendiri');
 check(approve?.disabled&&!has('Kembalikan'),'Tidak bisa mengembalikan sendiri atau tanpa alasan');
 type(document.querySelector('textarea[required]'),'Keputusan uji');await wait();
 check(!approve.disabled,'Alasan lengkap');
 window.confirm=()=>false;approve.click();await wait();
 check(!window.decision,'Batal sebelum pengesahan');
 window.confirm=()=>true;approve.click();await wait();
 check(window.decision?.p_action==='approve_self'&&window.decision.p_reason==='Keputusan uji','Keputusan khusus');
 check(has('Pengecualian Direktur')&&has('Keputusan uji'),'Riwayat khusus');
 window.board={...window.board,requests:[{...request,mine:false}]};
 click('Muat ulang');await wait();click('Tinjau');await wait();
 check(has('Sahkan sebagai kebijakan aktif')&&has('Kembalikan')&&!has('Sahkan usulan sendiri'),'Jalur biasa');
 const grant=permission=>({id:permission,userId:'account',email:'uji@example.invalid',permission,branchId:null,active:true});
 window.settings={supportsPolicy:true,supportsPolicyDecide:true,grants:[grant('policy.manage')]};
 mount(<StaffingAccessSettings/>);await wait();
 const box=label=>document.querySelector('input[type=checkbox][aria-label*="'+label+'"]');
 click('Atur');await wait();
 check(has('migrasi 38')&&!box('Pengecualian Direktur'),'Instalasi lama');
 window.settings={...window.settings,supportsPolicySelfApprove:true};
 mount(<StaffingAccessSettings key="38"/>);await wait();
 click('Atur');await wait();
 const exception=box('Pengecualian Direktur');
 check(exception?.disabled,'Perlu dua mandat dasar');
 box('policy.decide').click();await wait();exception.click();await wait();
 check(exception.checked,'Pilih pengecualian');
 window.confirm=()=>false;click('Simpan perubahan');await wait();
 check(!window.savedAccess,'Batal pemberian mandat');
 window.confirm=text=>text.includes('uji@example.invalid');
 window.settings={...window.settings,grants:['policy.manage','policy.decide','policy.self_approve'].map(grant)};
 click('Simpan perubahan');await wait();
 check(window.savedAccess?.p_user_id==='account'&&window.savedAccess.p_employee_id==='emp'&&
   window.savedAccess.p_revoke_id===null&&window.savedAccess.p_changes.length===1&&
   window.savedAccess.p_changes[0].permission==='policy.decide'&&exception.checked,'Simpan sekaligus tanpa UID manual');
 exception.click();await wait();
 window.settings={...window.settings,grants:window.settings.grants.slice(0,2)};
 click('Simpan perubahan');await wait();
 check(window.savedAccess.p_revoke_id==='policy.self_approve'&&!exception.checked,'Cabut pengecualian');
 window.settings={...window.settings,supportsPersonalSalary:true,supportsWageDecide:true,
   grants:['policy.manage','policy.decide','policy.self_approve','wage.decide'].map(grant)};
 mount(<StaffingAccessSettings key="49"/>);await wait();click('Atur');await wait();
 box('Persetujuan gaji pokok pribadi Direktur').click();await wait();click('Simpan perubahan');await wait();
 check(window.personalAccess?.p_user_id==='account'&&window.personalAccess.p_changes.length===0,'Mandat pribadi');
 window.settings={...window.settings,supportsPersonalPayroll:true};
 mount(<StaffingAccessSettings key="50"/>);await wait();click('Atur');await wait();
 for(const label of ['tunjangan tetap pribadi','tunjangan tidak tetap pribadi','honorarium pribadi']){
   box(label).click();await wait();
 }
 click('Simpan perubahan');await wait();
 check(window.payrollAccess?.p_personal.length===3&&window.payrollAccess.p_changes.length===0,'Simpan tiga mandat pribadi');
 check(!box('lembur pribadi')&&!box('THR Keagamaan pribadi'),'Instalasi 50');
 window.settings={...window.settings,supportsPersonalOvertimeThr:true};
 mount(<StaffingAccessSettings key="51"/>);await wait();click('Atur');await wait();
 box('lembur pribadi').click();await wait();box('THR Keagamaan pribadi').click();await wait();
 click('Simpan perubahan');await wait();
 check(window.payrollAccess.p_personal.map(x=>x.permission).sort().join(',')==='wage.personal_overtime,wage.personal_thr','Dua mandat lembur dan THR');
 check(!box('Insentif & Bonus pribadi'),'Instalasi 51');
 window.settings={...window.settings,supportsPersonalBonus:true};
 mount(<StaffingAccessSettings key="52"/>);await wait();click('Atur');await wait();
 box('Insentif & Bonus pribadi').click();await wait();click('Simpan perubahan');await wait();
 check(window.payrollAccess.p_personal.length===1&&window.payrollAccess.p_personal[0].permission==='wage.personal_bonus','Mandat insentif dan bonus');
 const proposal={id:'pay',employee:'Uji',job:'Guru',branch:'Pusat',branchId:'B',grade:'G1',effective:'2027-01-01',
   amount:4000000,recommended:4000000,components:{minimum:3000000,fixed:0},policyStale:false,
   ownProposal:true,decisionConflict:true,recipientConflict:false,canApproveOwn:true};
 window.pendingSalary=proposal;
 mount(<SalaryApproval/>);await wait();click('Tinjau usulan Anda');await wait();
 const ownButton=[...document.querySelectorAll('button')].find(b=>b.textContent==='Setujui usulan sendiri');
 check(ownButton?.disabled&&!has('Kembalikan'),'Alasan persetujuan gaji wajib');
 type(document.querySelector('textarea[required]'),'Dasar Direktur');await wait();
 window.confirm=()=>false;ownButton.click();await wait();
 check(!window.ownSalary,'Batal menetapkan gaji');
 window.confirm=()=>true;ownButton.click();await wait();
 check(window.ownSalary?.p_decision_id==='pay'&&window.ownSalary.p_reason==='Dasar Direktur','Penetapan khusus');
 check(has('Baru disetujui')&&has('Rp4.000.000')&&has('Tidak ada usulan yang menunggu'),'Penetapan tampil setelah persetujuan');
 click('Riwayat gaji');await wait();
 check(has('Riwayat gaji pokok · Uji')&&has('Pusat'),'Telusuri keputusan');
 click('Tutup');await wait();
 mount(<SalaryApproval key="reload"/>);await wait();
 check(!has('Baru disetujui')&&has('Uji')&&has('Akan berlaku (1)')&&has('Berakhir (1)'),'Riwayat tersimpan setelah muat ulang');
 click('Akan berlaku (1)');await wait();
 check(has('Mendatang')&&!has('Rp4.000.000'),'Filter periode');
 click('Semua (3)');await wait();
 type(document.querySelector('input[type=search]'),'lampau');await wait();
 check(has('Lampau')&&!has('Mendatang'),'Cari riwayat');
 window.pendingSalary={...proposal,recipientConflict:true,canApproveOwn:false};
 mount(<SalaryApproval key="recipient"/>);await wait();click('Tinjau usulan Anda');await wait();
 check(has('Anda adalah penerima gaji')&&!has('Setujui usulan sendiri'),'Gaji pribadi ditolak');
 window.pendingSalary={...window.pendingSalary,personalGrantId:'personal'};
 mount(<SalaryApproval key="personal"/>);await wait();click('Tinjau usulan Anda');await wait();
 const personalButton=[...document.querySelectorAll('button')].find(b=>b.textContent==='Setujui gaji pribadi');
 check(personalButton?.disabled&&!has('Kembalikan'),'Alasan pribadi wajib');
 type(document.querySelector('textarea[required]'),'SK pribadi');await wait();
 window.confirm=msg=>msg.includes('gaji pokok pribadi');
 personalButton.click();await wait();
 check(window.personalSalary?.p_grant_id==='personal'&&window.personalSalary.p_reason==='SK pribadi','Persetujuan pribadi');
 return 'PASS';
}
run().then(x=>document.title=x).catch(err=>document.title='FAIL '+err.message);
`;
await build({stdin:{contents:script,loader:'jsx',resolveDir:process.cwd()},bundle:true,jsx:'automatic',define:{'process.env.NODE_ENV':'"production"'},alias:{src:join(process.cwd(),'src')},outfile:join(dir,'test.js'),plugins:[{name:'isolated',setup(api){
api.onResolve({filter:/^src\/(lib\/supabase|components\/iconify|components\/loading-screen|layouts\/dashboard)$/},args=>({path:args.path,namespace:'stub'}));
api.onLoad({filter:/.*/,namespace:'stub'},()=>({contents:`export const Iconify=()=>null;
export const LoadingScreen=()=>null;
export const DashboardContent=({children})=>children;
export async function hrisRpc(name,p){
 if(name==='hris_ssu_review_queue')return {branches:[{id:'B',name:'Pusat'}],proposals:window.pendingSalary?[window.pendingSalary]:[]};
 if(name==='hris_get_wage_history'){
   if(p.p_cabang_id!=='B')throw Error('Cabang');
   const rows=[
    {decision_id:'future',pegawai_id:'f',employee_name:'Mendatang',official_salary:5000000,effective_from:'2099-01-01'},
    {decision_id:'old',pegawai_id:'o',employee_name:'Lampau',official_salary:3000000,effective_from:'2000-01-01',effective_to:'2001-01-01'}
   ];
   if(window.ownSalary)rows.push({decision_id:'pay',pegawai_id:'u',employee_name:'Uji',official_salary:4000000,effective_from:'2020-01-01'});
   return rows.filter(r=>!p.p_pegawai_id||r.pegawai_id===p.p_pegawai_id);
 }
 if(name==='hris_ssu_approve_own_salary'){window.ownSalary=p;window.pendingSalary=null;return p.p_decision_id;}
 if(name==='hris_save_personal_payroll_access'){window.payrollAccess=p;return window.settings}
 if(name==='hris_save_personal_salary_access'){window.personalAccess=p;return window.settings}
 if(name==='hris_ssu_approve_personal_salary'){window.personalSalary=p;window.pendingSalary=null;return p.p_decision_id;}
 if(name==='hris_staffing_access_settings')return window.settings;
 if(name==='hris_staffing_access_employees')return [{id:'emp',userId:'account',name:'Uji',email:'uji@example.invalid'}];
 if(name==='hris_save_ssu_director_access'){window.savedAccess=p;return window.settings}
 if(name==='hris_ssu_policy_board')return window.board;
 if(name==='hris_ssu_policy_action'){
  window.decision=p;
  return {...window.board,requests:[{...window.board.requests[0],status:'active',selfApproved:true,reason:p.p_reason,decided:'2026-01-02'}]};
 }
 if(name==='hris_ssu_notice')return {employee:'Penerima Uji',grade:'G1',job:'Staf',minimum:100,midpoint:120,maximum:140};
 if(name==='hris_ssu_minimums_for_year')return [{region:'Kab. Purworejo',revision:1,amount:2700000,source:'SK lama'}];
 if(name==='hris_ssu_salary_form')return {history:[],revision:0,allowances:[]};
 if(name==='hris_ssu_salary_from_payroll')return {recommended:100,grade:'G1',components:{region:'Wilayah',minimum:100,year:2026}};
 throw Error(name);
}`}));
}}]});
const page=join(dir,'test.html');
writeFileSync(page,'<!doctype html><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="connect-src \'none\'"><title>Waiting</title><div id="root"></div><script src="./test.js"></script>');
for (const width of [1280,390]) {
const r=spawnSync(browser,['--headless','--disable-background-networking','--disable-extensions','--no-first-run','--no-default-browser-check','--user-data-dir='+join(dir,'profile'+width),'--window-size='+width+',844','--virtual-time-budget=40000','--dump-dom',pathToFileURL(page).href],{encoding:'utf8',windowsHide:true,timeout:150000,maxBuffer:8000000});
if(r.error)throw r.error;
const result=r.stdout.match(/<title>(.*?)<\/title>/)?.[1];
assert.equal(result,'PASS',result||r.stderr.slice(-400));
console.log('Dokumen, konsultasi, minimum, pratinjau, persetujuan dan riwayat gaji SSU OK',width);
}
