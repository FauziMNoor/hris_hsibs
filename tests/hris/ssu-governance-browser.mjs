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
 check(has('Minimum 2026') && has('Lengkapi tunjangan'),'Validasi gaji');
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
 if(name==='hris_ssu_salary_checked')return p.p_action==='load'?{history:[],revision:0}:{recommended:100,grade:'G1',components:{region:'Wilayah',minimum:100,year:2026}};
 throw Error(name);
}`}));
}}]});
const page=join(dir,'test.html');
writeFileSync(page,'<!doctype html><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="connect-src \'none\'"><title>Waiting</title><div id="root"></div><script src="./test.js"></script>');
const r=spawnSync(browser,['--headless','--disable-background-networking','--disable-extensions','--no-first-run','--no-default-browser-check','--user-data-dir='+join(dir,'profile'),'--virtual-time-budget=25000','--dump-dom',pathToFileURL(page).href],{encoding:'utf8',windowsHide:true,timeout:150000,maxBuffer:8000000});
if(r.error)throw r.error;
const result=r.stdout.match(/<title>(.*?)<\/title>/)?.[1];
assert.equal(result,'PASS',result||r.stderr.slice(-400));
console.log('Dokumen, konsultasi, minimum, pratinjau gaji dan pengesahan SSU OK');
