// Navigasi parameter menggunakan RPC tiruan tanpa akses jaringan.
import { build } from 'esbuild';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import assert from 'node:assert/strict';

const browser = process.env.CHROME_BIN || 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const dir = mkdtempSync(join(tmpdir(), 'hris-calendar-'));
const script = String.raw`
import {createRoot} from 'react-dom/client';
import {MemoryRouter} from 'react-router';
import {ThemeProvider,createTheme} from '@mui/material';
import StaffingMap from './src/sections/hris/staffing-map.jsx';
const root=createRoot(document.getElementById('root'));
const wait=()=>new Promise(r=>setTimeout(r,500));
const check=(x,msg)=>{if(!x)throw Error(msg)};
const has=t=>document.body.textContent.includes(t);
const manual=()=>[...document.querySelectorAll('label')].some(el=>el.textContent==='Hari efektif bulan ini');
const click=async t=>{
 const b=[...document.querySelectorAll('button')].find(el=>el.textContent===t);
 check(b&&!b.disabled,'Tombol '+t);
 b.click();await wait();
};
async function run(){
 root.render(<MemoryRouter initialEntries={['/dashboard/perencanaan-pegawai?tahun=2027&bulan=7&tab=kebutuhan']}><ThemeProvider theme={createTheme()}><StaffingMap/></ThemeProvider></MemoryRouter>);
 await wait();
 check(has('memakai tanggal masuk HIBRO sementara'),'Kontrak sementara');
 await click('Guru');
 check(has('Tidak dihitung.')&&has('di luar periode kerja'),'Alokasi lama');
 await click('Ubah parameter');
 check(manual(),'Manual awal');
 async function choose(label){
   const field=[...document.querySelectorAll('[role=dialog] [role=combobox]')].find(el=>el.textContent.includes(label));
   check(field,'Sumber '+label);
   field.dispatchEvent(new MouseEvent('mousedown',{bubbles:true,button:0}));await wait();
   const options=document.querySelectorAll('[role=option]');
   options[label==='Manual'?1:0].click();await wait();
 }
 await choose('Manual');
 check(has('Tanggal KBM yang dikecualikan')&&has('2, 5')&&!manual(),'Pratinjau KBM');
 const all=[...document.querySelectorAll('[role=tab]')].find(el=>el.textContent.startsWith('Semua bulan'));
 all.click();await wait();
 check(has('Jun 2028')&&has('Jul 2027'),'Juli sampai Juni');
 await click('Simpan parameter');
 check(window.saved?.policy.teacherCalendar.days[7]===18&&window.saved.daysByMonth[7]===15,'Simpan kalender');
 check(has('18 hari efektif'),'Muat ulang otomatis');
 await click('Ubah parameter');await choose('Kalender guru HIBRO');
 check(manual(),'Kembali manual');
 await click('Simpan parameter');
 check(window.saved.policy.teacherCalendar===null&&window.saved.daysByMonth[7]===15,'Isian manual tetap');
}
run().then(()=>document.title='PASS').catch(e=>document.title='FAIL '+e.message);
`;
await build({
  stdin: { contents: script, loader: 'jsx', resolveDir: process.cwd() },
  bundle: true,
  jsx: 'automatic',
  define: { 'process.env.NODE_ENV': '"production"' },
  alias: { src: join(process.cwd(), 'src') },
  outfile: join(dir, 'test.js'),
  plugins: [
    {
      name: 'isolated',
      setup(api) {
        api.onResolve(
          {
            filter:
              /^src\/(lib\/supabase|components\/iconify|components\/loading-screen|layouts\/dashboard)$/,
          },
          (a) => ({ path: a.path, namespace: 'stub' })
        );
        api.onLoad({ filter: /.*/, namespace: 'stub' }, () => ({
          contents: `
 export const Iconify=()=>null, LoadingScreen=()=>null, DashboardContent=({children})=>children;
 export async function hrisRpc(name,p){
  if(name==='hris_staffing_workspace_with_contracts')return {branches:[{id:'b',cabang:'Uji',can_manage:true}],divisions:['Pendidikan'],jobs:[{id:'j',name:'Guru',branchId:'b'}],employees:[{id:'e',branch_id:'b',jabatan_id:'j',name:'Uji'}],contracts:{e:{provisional:true,periods:[{start:'2027-07-02',end:null}]}},students:[],allocations:[{id:'a',employee_id:'e',cabang_id:'b',jabatan_id:'j',name:'Uji',work_date:'2027-07-01',allocated_hours:2,work_type:'FT',revision:1}],plans:[],candidates:[],tahunAjaran:[]};
  if(name==='hris_get_staffing_parameters')return [{roleKey:'b:j',method:'workload',revision:1,division:'Pendidikan',parameters:window.saved??{daysByMonth:{7:15},policy:{effectiveDaysPerMonth:20}}}];
  if(name==='hris_staffing_calendar')return {year:p.p_year,yearId:'ta',start:'2027-07-01',end:'2028-06-30',weekdays:[1,2,3,4,5],scopes:[{scope:'branch:b',branch:'b',campus:'Uji',label:'Umum cabang',days:Object.fromEntries(Array.from({length:12},(_,i)=>[i+1,18])),excluded:{7:[2,5]}}]};
  if(name==='hris_save_staffing_parameters'){window.saved=p.p_parameters;return 2;}
  throw Error(name);
 }`,
        }));
      },
    },
  ],
});
const page = join(dir, 'index.html');
writeFileSync(
  page,
  `<!doctype html><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="connect-src 'none'"><title>Waiting</title><div id="root"></div><script src="./test.js"></script>`
);
for (const width of [1280, 390]) {
  const r = spawnSync(
    browser,
    [
      '--headless',
      '--disable-background-networking',
      '--disable-extensions',
      '--no-first-run',
      '--no-default-browser-check',
      '--user-data-dir=' + join(dir, 'profile' + width),
      '--window-size=' + width + ',844',
      '--virtual-time-budget=22000',
      '--dump-dom',
      pathToFileURL(page).href,
    ],
    { encoding: 'utf8', windowsHide: true, timeout: 60000, maxBuffer: 8000000 }
  );
  if (r.error) throw r.error;
  const title = r.stdout.match(/<title>(.*?)<\/title>/)?.[1];
  if (title !== 'PASS')
    console.error(
      r.stdout
        .slice(r.stdout.indexOf('<body'))
        .replace(/<[^>]*>/g, ' ')
        .replace(/\s+/g, ' ')
        .slice(0, 1300)
    );
  assert.equal(title, 'PASS', title || r.stderr.slice(-350));
  console.log('Kalender guru ' + width + ' OK');
}
