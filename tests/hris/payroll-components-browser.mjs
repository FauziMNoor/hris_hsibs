// UI terisolasi dengan RPC tiruan. Profil Chrome sementara tanpa koneksi ke Supabase.
import { build } from 'esbuild';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import assert from 'node:assert/strict';

const browser = process.env.CHROME_BIN || 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const dir = mkdtempSync(join(tmpdir(), 'hris-payroll-'));
const script = String.raw`
import {createRoot} from 'react-dom/client';
import {ThemeProvider,createTheme} from '@mui/material';
import ThpProjections from './src/sections/hris/thp-projections.jsx';
import PayrollBudget from './src/sections/hris/payroll-budget.jsx';
import PayrollReport from './src/sections/hris/payroll-report.jsx';
import StaffingBudget from './src/sections/hris/staffing-budget.jsx';
import PayrollPeriods from './src/sections/hris/payroll-periods.jsx';
import PayrollComponents from './src/sections/hris/payroll-components.jsx';
import FixedAllowances from './src/sections/hris/fixed-allowances.jsx';
import VariableAllowances from './src/sections/hris/variable-allowances.jsx';
import Thr from './src/sections/hris/thr.jsx';
import {SalaryDialog} from './src/sections/hris/ssu-salary-dialog.jsx';
const root=createRoot(document.getElementById('root'));
const theme=createTheme();
const wait=()=>new Promise(resolve=>setTimeout(resolve,450));
const check=(b,msg)=>{if(!b) throw Error(msg)};
const has=text=>document.body.textContent.includes(text);
const find=label=>[...document.querySelectorAll('button,[role=button]')].reverse().find(x=>x.textContent===label);
const click=async label=>{
 const el=find(label);check(el,'Tombol '+label);
 el.click();await wait();
};
const text=async(field,value)=>{
 Object.getOwnPropertyDescriptor(Object.getPrototypeOf(field),'value').set.call(field,value);
 field.dispatchEvent(new Event('input',{bubbles:true}));
 await wait();
};
async function run(){
 const testPersonal=async(workspace,record)=>{
   workspace.records=[{...record,ownProposal:true,canDecide:false,canApproveOwn:false,recipientConflict:true,personalGrantId:'mandat'}];
   await click('Muat ulang');
   await click('Tinjau usulan Anda');
   check(!find('Kembalikan')&&!find('Setujui usulan sendiri'),'Jalur khusus penerima');
   await click('Setujui penghasilan pribadi');
   check(find('Konfirmasi persetujuan pribadi')?.disabled,'Alasan pribadi wajib');
   await text(document.querySelector('[role=dialog] textarea[required]'),'Dasar pribadi');
   await click('Konfirmasi persetujuan pribadi');
   const evidence=workspace===window.thr?window.request.p_input:window.request.p_items;
   check(window.request.p_action==='approve_personal'&&evidence?.grantId==='mandat'&&!window.request.p_expected&&window.request.p_reason==='Dasar pribadi','RPC pribadi');
 };
 const testOwn=async workspace=>{
   const record=workspace.records[0];
   workspace.records=[{...record,ownProposal:true,canDecide:false,canApproveOwn:true,recipientConflict:false}];
   await click('Muat ulang');
   await click('Tinjau usulan Anda');
   check(!find('Kembalikan')&&!find('Setujui'),'Pengecualian hanya untuk persetujuan khusus');
   await click('Setujui usulan sendiri');
   check(find('Konfirmasi persetujuan sendiri')?.disabled,'Wajib alasan');
   await text(document.querySelector('[role=dialog] textarea[required]'),'Dasar uji Direktur');
   await click('Konfirmasi persetujuan sendiri');
   check(window.request.p_action==='approve_self'&&window.request.p_reason==='Dasar uji Direktur'&&!window.request.p_items,'RPC persetujuan khusus');
   check(!document.querySelector('[role=dialog]')&&document.documentElement.scrollWidth<=innerWidth+1,'Konfirmasi ditutup');
   return record;
 };
 window.catalog={manage:true,items:[]};
 window.writes=0;
 window.missing=true;
 root.render(<ThemeProvider theme={theme}><PayrollComponents/></ThemeProvider>);
 await wait();
 check(has('migrasi 39')&&!find('Tambah komponen'),'Migrasi');
 window.missing=false;
 await click('Coba lagi');
 check(has('Katalog masih kosong'),'Katalog kosong');
 const ruleValues=()=>[...document.querySelectorAll('#component-form [role=combobox]')].slice(-7).map(el=>el.nextElementSibling.value).join(',');
 const chooseComponent=async(index,label)=>{
   document.querySelectorAll('#component-form [role=combobox]')[index].dispatchEvent(new MouseEvent('mousedown',{bubbles:true,button:0}));
   await wait();
   [...document.querySelectorAll('[role=option]')].find(el=>el.textContent===label).click();
   await wait();
 };
 const nonCash='review,no,no,no,no,review,review';
 await click('Tambah komponen');
 await click('Mes dan tempat tinggal');
 check(ruleValues()===nonCash,'Aturan contoh nonkas');
 const helpButtons=document.querySelectorAll('#component-form button[aria-expanded]');
 check(helpButtons.length===7,'Tujuh ikon bantuan');
 for(const button of helpButtons){
   button.click();await wait();
   check(document.getElementById(button.getAttribute('aria-controls'))?.textContent.includes('?'),'Penjelasan '+button.ariaLabel);
   const editor=document.querySelector('#component-form');
   check(editor.scrollWidth<=editor.clientWidth+1,'Lebar bantuan');
 }
 await click('Batal');
 await click('Tambah komponen');
 await chooseComponent(0,'Fasilitas nonkas');
 check(ruleValues()===nonCash,'Aturan kategori nonkas');
 await chooseComponent(4,'Perlu ditinjau');
 await chooseComponent(6,'Ya');
 await chooseComponent(0,'Tunjangan tetap');
 check(ruleValues()==='review,review,review,yes,review,review,review','Lepas isian otomatis');
 await chooseComponent(0,'Fasilitas nonkas');
 check(ruleValues()==='review,review,no,yes,no,review,review','Pertahankan pilihan manual');
 await click('Batal');
 await click('Tambah komponen');
 await click('Piket asrama');
 const form=document.querySelector('form');
 check(form.querySelector('input').value==='PIKET_ASRAMA'&&has('Per shift'),'Contoh');
 check(form.scrollWidth<=form.clientWidth+1,'Lebar formulir');
 await text(form.querySelector('input'),'X');
 await click('Simpan');
 check(!window.writes&&has('Kode harus'),'Validasi');
 await text(form.querySelector('input'),'piket_asrama');
 await click('Simpan');
 check(window.writes===1&&has('PIKET_ASRAMA')&&has('7 perlu ditinjau'),'Simpan');
 await click('Ubah');
 check(document.querySelector('form input').disabled,'Kode permanen');
 await chooseComponent(0,'Fasilitas nonkas');
 check(ruleValues()===Array(7).fill('review').join(','),'Aturan versi lama tetap utuh');
 await click('Batal');
 await click('Ubah');
 await text(document.querySelectorAll('form input')[1],'Piket malam');
 window.fail=true;
 await click('Simpan');
 check(has('Versi berubah')&&document.querySelectorAll('form input')[1].value==='Piket malam','Galat mempertahankan isian');
 window.fail=false;
 await click('Simpan');
 await click('Rincian');
 check(has('Piket malam')&&has('Piket asrama')&&has('Versi 2'),'Riwayat');
 await click('Tutup');
 await click('Arsipkan');
 await click('Arsipkan');
 check(!find('Ubah')&&has('berhasil diarsipkan'),'Arsip');
 const combo=document.querySelectorAll('[role=combobox]')[1];
 combo.dispatchEvent(new MouseEvent('mousedown',{bubbles:true,button:0}));
 await wait();
 const archived=[...document.querySelectorAll('[role=option]')].find(el=>el.textContent==='Diarsipkan');
 check(archived,'Filter arsip');
 archived.click();await wait();
 await click('Pulihkan');
 await click('Pulihkan');
 check(has('berhasil dipulihkan')&&has('Piket malam'),'Pemulihan');
 window.catalog.manage=false;
 await click('Muat ulang');
 check(has('Hanya lihat')&&!find('Tambah komponen')&&!find('Ubah')&&!find('Arsipkan')&&find('Rincian'),'Mode baca');
 check(window.writes===4,'Jumlah perubahan');
 const input=document.querySelector('input');
 await text(input,'xyz');
 check(!find('Rincian'),'Pencarian');
 await text(input,'piket');
 check(find('Rincian'),'Hasil pencarian');
 check(document.documentElement.scrollWidth<=innerWidth+1,'Lebar halaman');
 const employee={id:'A',name:'Uji',branch:'B'};
 const branch={id:'B',name:'Cabang uji',draft:true};
 const component={code:'WALI',name:'Wali kelas',revision:2,method:'amount'};
 window.fixed={employees:[employee],branches:[branch],catalog:[component],records:[]};
 root.render(<ThemeProvider theme={theme}><FixedAllowances/></ThemeProvider>);
 await wait();
 check(has('Belum ditetapkan'),'Belum ada penetapan');
 await click('Buat usulan');
 await text(document.querySelector('[role=dialog] input[type=date]'),'2026-06-01');
 const select=document.querySelector('[role=dialog] [role=combobox]');
 select.dispatchEvent(new MouseEvent('mousedown',{bubbles:true,button:0}));
 await wait();
 document.querySelector('[role=option]').click();await wait();
 await text(document.querySelector('[role=dialog] input[inputmode=decimal]'),'120000');
 await text(document.querySelector('[role=dialog] textarea'),'SK Uji');
 check(has('Rp120.000'),'Jumlah tunjangan');
 await click('Simpan draf');
 check(window.request.p_items[0].revision===2&&window.request.p_items[0].amount===120000,'Kirim versi dan nominal');
 await click('Lanjutkan');
 await click('Ajukan ke Direktur');
 check(window.request.p_revision===1&&window.request.p_id==='1','Pengajuan draf');
 window.fixed.branches=[{...branch,draft:false}];
 window.fixed.records[0].canDecide=true;
 await click('Muat ulang');
 await click('Menunggu Direktur (1)');
 const fixedPending=await testOwn(window.fixed);
 await testPersonal(window.fixed,fixedPending);
 window.fixed.records=[fixedPending];
 await click('Muat ulang');
 await click('Tinjau');
 check(has('SK Uji')&&has('Wali kelas'),'Snapshot Direktur');
 await click('Setujui');
 await click('Setujui dan tetapkan');
 check(window.request.p_action==='approve'&&!window.request.p_items,'Setujui tanpa mengubah nominal');
 await click('Pegawai');
 check(!find('Revisi')&&!find('Buat usulan'),'Baca saja');
 check(document.documentElement.scrollWidth<=innerWidth+1,'Lebar daftar tunjangan');
 root.render(<ThemeProvider theme={theme}><SalaryDialog person={{employeeId:'A',name:'Uji',salaryBranches:[branch]}} date="2026-07-01" onSaved={()=>window.saved=true}/></ThemeProvider>);
 await wait();
 check(has('Wali kelas')&&has('Rp120.000')&&has('SK Uji')&&!has('Dasar verifikasi tunjangan tetap'),'Otomatis pada tanggal berlaku');
 const start=document.querySelector('[role=dialog] input[type=date]');
 await text(start,'2026-05-01');
 check(has('belum ditetapkan')&&!has('Dasar verifikasi tunjangan tetap')&&!has('Rp120.000'),'Sebelum tanggal berlaku');
 await text(start,'2026-07-01');
 await click('Periksa rekomendasi');
 await click('Ajukan ke Direktur');
 check(window.saved&&window.request.p_allowance_id==='1'&&!('p_fixed' in window.request)&&!('p_basis' in window.request),'Integrasi formulir pokok');
 window.variable={employees:[{...employee,previous:120000}],branches:[{...branch,draft:true}],bases:[],catalog:[
   {code:'PIKET',name:'Piket malam',revision:1,method:'shift',frequency:'monthly',effective:''}
 ],records:[]};
 root.render(<ThemeProvider theme={theme}><VariableAllowances/></ThemeProvider>);
 await wait();
 check(has('Rp120.000')&&has('Belum ditetapkan'),'Pembanding bulan lalu');
 await click('Buat usulan');
 document.querySelector('[role=dialog] [role=combobox]').dispatchEvent(new MouseEvent('mousedown',{bubbles:true,button:0}));
 await wait();
 document.querySelector('[role=option]').click();await wait();
 const fields=document.querySelectorAll('[role=dialog] input[inputmode=decimal]');
 await text(fields[1],'50000');
 await click('Simpan draf');
 check(has('Lengkapi angka positif'),'Kuantitas wajib');
 await text(fields[0],'3');
 await text(document.querySelector('[role=dialog] textarea'),'Jadwal rencana piket');
 check(has('Rp150.000'),'Subtotal piket');
 await click('Simpan draf');
 check(window.request.p_items[0].qty===3&&window.request.p_items[0].rate===50000,'Simpan kuantitas dan tarif');
 await click('Lanjutkan');
 await click('Ajukan ke Direktur');
 window.variable.branches=[{...branch,draft:false}];
 window.variable.records[0].canDecide=true;
 await click('Muat ulang');
 await click('Menunggu Direktur (1)');
 const variablePending=await testOwn(window.variable);
 await testPersonal(window.variable,variablePending);
 window.variable.records=[variablePending];
 await click('Muat ulang');
 await click('Tinjau');
 check(has('3 shift')&&has('Jadwal rencana piket'),'Rincian untuk Direktur');
 await click('Setujui');
 await click('Setujui dan tetapkan');
 await click('Pegawai');
 check(has('+Rp30.000')&&!find('Koreksi'),'Selisih bulan lalu dan mode baca');
 check(document.documentElement.scrollWidth<=innerWidth+1,'Lebar daftar tunjangan tidak tetap');
 const monthInput=document.querySelector('input[type=month]');
 await text(monthInput,monthInput.value==='2030-01'?'2030-02':'2030-01');
 check(has('Belum ditetapkan')&&!has('+Rp30.000'),'Ganti bulan tanpa menyalin nilai');
 window.honor={employees:[employee],branches:[{...branch,draft:true}],bases:[],catalog:[
   {code:'AJAR',name:'Honor guru pengganti',revision:1,method:'jp',frequency:'monthly',effective:'',stack:'review'}
 ],records:[]};
 root.render(<ThemeProvider theme={theme}><VariableAllowances key="honor" honor/></ThemeProvider>);
 await wait();
 check(has('Honorarium & Penghasilan Tambahan')&&!has('Piket malam'),'Halaman honor terpisah');
 await click('Buat usulan');
 document.querySelector('[role=dialog] [role=combobox]').dispatchEvent(new MouseEvent('mousedown',{bubbles:true,button:0}));
 await wait();
 document.querySelector('[role=option]').click();await wait();
 const jp=document.querySelectorAll('[role=dialog] input[inputmode=decimal]');
 check(has('JP tambahan'),'Satuan JP');
 await text(jp[0],'4');
 await text(jp[1],'25000');
 await click('Simpan draf');
 check(has('Isi referensi kegiatan'),'Referensi wajib untuk honor bulanan');
 await text(document.querySelector('[role=dialog] input[type=text]:not([inputmode])'),' sk-9 ');
 const notes=document.querySelectorAll('[role=dialog] textarea:not([aria-hidden])');
 await text(notes[0],'Mengajar kelas 9');
 await text(notes[1],'Surat tugas uji');
 check(has('Rp100.000'),'Jumlah honor JP');
 await click('Simpan draf');
 check(window.request.p_items[0].event==='SK-9'&&window.request.p_items[0].task==='Mengajar kelas 9','Bukti tugas');
 await click('Lanjutkan');
 await click('Ajukan ke Direktur');
 window.honor.branches=[{...branch,draft:false}];
 window.honor.records[0].canDecide=true;
 await click('Muat ulang');
 await click('Menunggu Direktur (1)');
 const honorPending=await testOwn(window.honor);
 await testPersonal(window.honor,honorPending);
 window.honor.records=[honorPending];
 await click('Muat ulang');
 await click('Tinjau');
 check(has('4 JP')&&has('Mengajar kelas 9')&&has('SK-9'),'Rincian honor');
 await click('Setujui');
 await click('Setujui dan tetapkan');
 await click('Penugasan disetujui');
 check(has('1 penugasan')&&has('Rp100.000')&&has('SK-9'),'Rekap penugasan');
 const filter=[...document.querySelectorAll('input[type=text]')].at(-1);
 await text(filter,'ujian');
 check(has('0 penugasan'),'Filter rekap honor');
 await text(filter,'kelas 9');
 check(has('1 penugasan')&&document.documentElement.scrollWidth<=innerWidth+1,'Lebar rekap honor');
 const salary={employee:'A',branch:'B',from:'2026-10-28',to:null};
 window.ot={employees:[employee],branches:[{...branch,draft:true}],records:[],
   bases:[{...salary,id:'base',amount:3000000}],fixed:[{...salary,id:'fixed',amount:460000}],
   catalog:[{code:'LEMBUR',name:'Upah lembur',revision:1,method:'hour',frequency:'monthly',effective:''}]};
 root.render(<ThemeProvider theme={theme}><VariableAllowances key="overtime" overtime/></ThemeProvider>);
 await wait();
 await text(document.querySelector('input[type=month]'),'2028-02');
 await click('Buat usulan');
 const modal=document.querySelector('[role=dialog]');
 const pick=async i=>{
   modal.querySelectorAll('[role=combobox]')[i].dispatchEvent(new MouseEvent('mousedown',{bubbles:true,button:0}));
   await wait();
   document.querySelector('[role=option]').click();
   await wait();
 };
 await pick(0);
 await text(modal.querySelector('input[type=date]'),'2028-02-03');
 await pick(1);
 const otFields=modal.querySelectorAll('input[type=text]');
 await text(otFields[0],'17:00');
 await text(otFields[1],'19:00');
 check(has('Rp70.000')&&has('Rp20.000')&&has('Mulai Senin 2028-01-31'),'Pratinjau lembur');
 await text(otFields[1],'23:30');
 check(has('Ada jam antara')&&has('1.400 kkal')&&has('Hanya bisa disimpan'),'Tugas malam dan batas umum');
 await text(otFields[1],'19:00');
 await click('Ajukan ke Direktur');
 check(has('Isi tugas dan rujukan'),'Validasi bukti');
 const details=modal.querySelectorAll('textarea:not([aria-hidden])');
 await text(details[0],'Persiapan ujian');
 await text(otFields[2],'Persetujuan 1');
 await text(details[1],'Surat perintah 1');
 modal.querySelectorAll('input[type=checkbox]')[1].click();
 await wait();
 check(modal.scrollWidth<=modal.clientWidth+1,'Lebar dialog lembur');
 await click('Ajukan ke Direktur');
 check(window.request.p_items[0].fixedId==='fixed'&&!window.request.p_items[0].amount,'Referensi sumber lembur');
 await click('Menunggu Direktur (1)');
 const otPending=await testOwn(window.ot);
 await testPersonal(window.ot,otPending);
 window.ot.records=[otPending];
 await click('Muat ulang');
 await click('Tinjau');
 check(has('Persetujuan 1')&&has('Persiapan ujian')&&has('Rp70.000'),'Bukti dan nominal lembur');
 await click('Setujui');
 await click('Setujui dan tetapkan');
 await click('Rincian lembur disetujui');
 check(has('2 jam')&&has('Rp70.000')&&has('Persiapan ujian')&&document.documentElement.scrollWidth<=innerWidth+1,'Rekap lembur');
 window.thr={employees:[{...employee,start:'2027-09-01',active:true}],branches:[{...branch,draft:true}],records:[],
   catalog:[{code:'THR',name:'THR keagamaan',revision:1,method:'rule',frequency:'annual'}]};
 root.render(<ThemeProvider theme={theme}><Thr/></ThemeProvider>);
 await wait();
 await text(document.querySelector('input[inputmode=numeric]'),'2028');
 await click('Buat usulan');
 const thrDialog=document.querySelector('[role=dialog]');
 const chooseThr=async i=>{
   thrDialog.querySelectorAll('[role=combobox]')[i].dispatchEvent(new MouseEvent('mousedown',{bubbles:true,button:0}));
   await wait();
   document.querySelector('[role=option]').click();
   await wait();
 };
 await chooseThr(0);
 await chooseThr(1);
 await text(thrDialog.querySelector('input[type=date]'),'2028-03-01');
 await click('Gunakan H-7');
 check(thrDialog.querySelectorAll('input[type=date]')[1].value==='2028-02-23','H-7 THR');
 await chooseThr(2);
 await chooseThr(3);
 await click('Ajukan ke Direktur');
 check(has('Klik Hitung THR'),'Cegah usulan tanpa hitung');
 thrDialog.querySelector('input[type=checkbox]').click();
 await wait();
 await click('Hitung THR');
 check(has('Rp2.000.000')&&has('6 bulan')&&has('Prorata'),'Pratinjau THR');
 check(thrDialog.scrollWidth<=thrDialog.clientWidth+1,'Lebar dialog THR');
 await text(thrDialog.querySelector('textarea:not([aria-hidden])'),'SK kalender 2028');
 await click('Ajukan ke Direktur');
 check(window.request.p_expected.amount===2000000&&window.request.p_input.verified,'Rincian THR');
 await click('Menunggu Direktur (1)');
 const thrPending=await testOwn(window.thr);
 check(!window.request.p_input&&!window.request.p_expected,'Tidak mengubah data THR saat menyetujui');
 await testPersonal(window.thr,thrPending);
 window.thr.records=[thrPending];
 await click('Muat ulang');
 await click('Tinjau');
 check(has('SK kalender 2028')&&has('Rp2.000.000'),'Keputusan THR');
 await click('Setujui');
 await click('Setujui dan tetapkan');
 await click('Jadwal disetujui');
 check(has('2028-02')&&has('Rp2.000.000')&&document.documentElement.scrollWidth<=innerWidth+1,'Jadwal THR');
 window.bonuses={employees:[employee],branches:[{...branch,draft:true}],records:[],bases:[],
   catalog:[{code:'MUTU',name:'Mutu layanan TU',revision:1,method:'amount',frequency:'monthly',stack:'review',effective:''},
   {code:'TAHUN',name:'Bonus tahunan',revision:1,method:'amount',frequency:'annual',stack:'review',effective:''}]};
 root.render(<ThemeProvider theme={theme}><VariableAllowances key="bonus" bonus/></ThemeProvider>);
 await wait();
 check(has('Insentif & Bonus')&&has('Panduan insentif'),'Halaman Insentif & Bonus');
 await text(document.querySelector('input[type=month]'),'2028-02');
 await click('Buat usulan');
 const awardDialog=document.querySelector('[role=dialog]');
 const pickAward=async(i,j)=>{
   awardDialog.querySelectorAll('[role=combobox]')[i].dispatchEvent(new MouseEvent('mousedown',{bubbles:true,button:0}));
   await wait();
   document.querySelectorAll('[role=option]')[j].click();await wait();
 };
 for(const i of [0,1]){
   if(i)await click('Tambah komponen');
   await pickAward(i*2,i);
   await pickAward(i*2+1,i);
   if(i)await pickAward(4,1);
   const dates=awardDialog.querySelectorAll('input[type=date]');
   await text(dates[i*3+1],'2028-01-01');
   await text(dates[i*3+2],'2028-01-31');
   await text(awardDialog.querySelectorAll('input[type=text]:not([inputmode])')[i],i?'PP-2':'SK-1');
   const evidence=awardDialog.querySelectorAll('textarea:not([aria-hidden])');
   await text(evidence[i*2],i?'Masa kerja terpenuhi':'Mutu terverifikasi');
   await text(awardDialog.querySelectorAll('input[inputmode=decimal]')[i],i?'200000':'100000');
   if(!i){
     await click('Simpan draf');
     check(has('Isi referensi program'),'Bukti wajib');
   }
   await text(evidence[i*2+1],i?'Laporan keuangan':'Rekap mutu');
 }
 check(has('Rp300.000')&&awardDialog.scrollWidth<=awardDialog.clientWidth+1,'Total dan lebar dialog insentif');
 await text([...awardDialog.querySelectorAll('textarea:not([aria-hidden])')].at(-1),'Rujukan penghitungan');
 await click('Simpan draf');
 check(window.request.p_items[1].sourceType==='pp'&&window.request.p_items[0].award==='incentive','Dasar insentif dan bonus');
 await click('Lanjutkan');
 await click('Ajukan ke Direktur');
 await click('Menunggu Direktur (1)');
 const bonusPending=await testOwn(window.bonuses);
 await testPersonal(window.bonuses,bonusPending);
 await click('Rekap disetujui');
 check(has('2 rincian')&&has('Rp100.000')&&has('Rp200.000')&&document.documentElement.scrollWidth<=innerWidth+1,'Rekap bonus dan insentif');
 await click('Rp200.000');
 check(has('Laporan keuangan')&&has('Dasar pribadi')&&has('Rekap mutu')&&has('Penghasilan pribadi'),'Riwayat bukti bonus dan persetujuan pribadi');
 await click('Tutup');
 window.adjustment={employees:[employee],branches:[branch],records:[]};
 root.render(<ThemeProvider theme={theme}><VariableAllowances key="adjustment" adjustment/></ThemeProvider>);
 await wait();
 check(has('Prorata, Rapel & Koreksi')&&has('Bulan rencana'),'Halaman penyesuaian');
 await text(document.querySelector('input[type=month]'),'2028-03');
 await click('Buat usulan');
 const adj=document.querySelector('[role=dialog]');
 const chooseAdj=async(i,j)=>{
   adj.querySelectorAll('[role=combobox]')[i].dispatchEvent(new MouseEvent('mousedown',{bubbles:true,button:0}));
   await wait();
   document.querySelectorAll('[role=option]')[j].click();await wait();
 };
 await text(adj.querySelector('input[type=month]'),'2028-02');
 await chooseAdj(0,0);
 await chooseAdj(1,0);
 await chooseAdj(2,0);
 await text(adj.querySelector('input[inputmode=numeric]'),'19');
 check(has('Rp190.000')&&has('Rp-100.000'),'Hitung selisih prorata');
 await click('Simpan draf');
 check(has('Lengkapi alasan'),'Wajib bukti');
 await click('Tambah penyesuaian');
 await text(adj.querySelectorAll('input[type=month]')[1],'2028-01');
 await chooseAdj(3,1);
 await chooseAdj(4,0);
 await text(adj.querySelector('input[inputmode=decimal]'),'340000');
 const adjNotes=adj.querySelectorAll('textarea:not([aria-hidden])');
 for(const [i,note] of ['Mulai tugas','SK asal','Kenaikan','SK rapel','Rekap TU'].entries()) await text(adjNotes[i],note);
 check(has('Rp-50.000')&&adj.scrollWidth<=adj.clientWidth+1,'Selisih bersih dan lebar dialog');
 await click('Simpan draf');
 check(window.request.p_items[0].divisor===29&&window.request.p_items[1].origin==='2028-01-01','Pembagi dan asal');
 await click('Lanjutkan');
 await click('Ajukan ke Direktur');
 await click('Menunggu Direktur (1)');
 const adjPending=await testOwn(window.adjustment);
 await testPersonal(window.adjustment,adjPending);
 await click('Rekap disetujui');
 check(has('Pengurangan')&&has('Penambahan')&&document.documentElement.scrollWidth<=innerWidth+1,'Rekap selisih');
 await click('+Rp50.000');
 check(has('SK rapel')&&has('SK asal')&&has('Dasar pribadi'),'Bukti dan persetujuan pribadi penyesuaian');
 await click('Tutup');
 for(const scheme of ['health','employment']){
   window.bpjs={employees:[employee],branches:[branch],records:[]};
   root.render(<ThemeProvider theme={theme}><VariableAllowances key={scheme} scheme={scheme}/></ThemeProvider>);
   await wait();
   await click('Buat usulan');
   const dlg=document.querySelector('[role=dialog]');
   await click('Ajukan ke Direktur');
   check(has('Hitung iuran dan periksa'),'Pratinjau wajib');
   for(let i=0;i<(scheme==='health'?1:6);i++){
     dlg.querySelectorAll('[role=combobox]')[i].dispatchEvent(new MouseEvent('mousedown',{bubbles:true,button:0}));
     await wait();document.querySelector('[role=option]').click();await wait();
   }
   if(scheme==='employment')await text(dlg.querySelector('input[inputmode=numeric]'),'9000000');
   const notes=dlg.querySelectorAll('textarea:not([aria-hidden])');
   await text(notes[0],'Edaran uji');
   await text(notes[1],'Verifikasi TU');
   await click('Hitung iuran');
   check(has('Rincian iuran')&&has('Biaya lembaga')&&dlg.scrollWidth<=dlg.clientWidth+1,'Rincian BPJS');
   await click('Ajukan ke Direktur');
   check(window.request.p_expected.input.reference==='Edaran uji'&&window.request.p_scheme===scheme,'Usulan BPJS');
   await click('Menunggu Direktur (1)');
   await click('Tinjau usulan Anda');
   await click('Setujui iuran pribadi');
   check(find('Konfirmasi persetujuan pribadi').disabled,'Alasan BPJS wajib');
   await text(document.querySelector('[role=dialog] textarea[required]'),'Dasar pribadi');
   await click('Konfirmasi persetujuan pribadi');
   check(window.request.p_items.grantId==='mandat'&&window.request.p_action==='approve_personal','Mandat BPJS');
   await click('Riwayat');await click('Rincian');
   check(has('Iuran pribadi')&&has('Dasar pribadi')&&document.documentElement.scrollWidth<=innerWidth+1,'Audit BPJS');
   await click('Tutup');
 }
 for(const tax of ['tax_profile','pph21']){
   const profile=tax==='tax_profile';
   window.tax={employees:[{...employee,profile:{method:'gross',status:'TK/0',category:'A',end:12}}],branches:[branch],records:[]};
   root.render(<ThemeProvider theme={theme}><VariableAllowances key={tax} tax={tax}/></ThemeProvider>);
   await wait();
   await click('Buat usulan');
   const dlg=document.querySelector('[role=dialog]');
   if(profile){
     for(const i of [0,1]){
       dlg.querySelectorAll('[role=combobox]')[i].dispatchEvent(new MouseEvent('mousedown',{bubbles:true,button:0}));
       await wait();document.querySelector('[role=option]').click();await wait();
     }
   }else await text(dlg.querySelector('input[inputmode=numeric]'),'0');
   const notes=dlg.querySelectorAll('textarea:not([aria-hidden])');
   await text(notes[0],'Bukti TU');await text(notes[1],'Verifikasi TU');
   dlg.querySelector('input[type=checkbox]').click();await wait();
   await click(profile?'Periksa profil':'Hitung PPh 21');
   check(has(profile?'PTKP setahun':'Potongan PPh 21')&&dlg.scrollWidth<=dlg.clientWidth+1,'Rincian pajak');
   await click('Ajukan ke Direktur');
   check(window.request.p_expected.input.verified&&window.request.p_scheme===tax,'Pengajuan pajak');
   await click('Menunggu Direktur (1)');await click('Tinjau usulan Anda');
   await click('Setujui pajak pribadi');
   check(find('Konfirmasi persetujuan pribadi').disabled,'Alasan pajak wajib');
   await text(document.querySelector('[role=dialog] textarea[required]'),'Dasar pribadi');
   await click('Konfirmasi persetujuan pribadi');
   check(window.request.p_items.grantId==='mandat'&&window.request.p_action==='approve_personal','Mandat pajak');
   await click('Riwayat');await click('Rincian');
   check(has('Pajak pribadi')&&has('Dasar pribadi')&&document.documentElement.scrollWidth<=innerWidth+1,'Audit pajak');
   await click('Tutup');
 }
 window.ded={employees:[employee],branches:[branch],records:[],catalog:[{code:'KASBON',name:'Kasbon',revision:1}]};
 root.render(<ThemeProvider theme={theme}><VariableAllowances key="ded" deduction/></ThemeProvider>);
 await wait();await click('Buat usulan');
 const panel=document.querySelector('[role=dialog]');
 panel.querySelector('[role=combobox]').dispatchEvent(new MouseEvent('mousedown',{bubbles:true,button:0}));
 await wait();document.querySelector('[role=option]').click();await wait();
 for(const [key,val] of Object.entries({wage:'2000000',available:'1700000',ref:'KB-1',recipient:'HSIBS',balance:'1500000',rate:'1000000',proof:'PK 1'}))await text(panel.querySelector('[name='+key+']'),val);
 panel.querySelector('input[type=checkbox]').click();await wait();
 await text(panel.querySelector('textarea[required]'),'Bukti TU');
 await click('Hitung potongan');
 check(has('Total potongan')&&panel.scrollWidth<=panel.clientWidth+1,'Pratinjau potongan');
 await click('Ajukan ke Direktur');
 check(window.request.p_expected.input.verified&&!('p_scheme' in window.request),'Pengajuan potongan');
 await click('Menunggu Direktur (1)');await click('Tinjau usulan Anda');
 await click('Setujui potongan pribadi');
 check(find('Konfirmasi persetujuan pribadi').disabled,'Alasan potongan wajib');
 await text(document.querySelector('[role=dialog] textarea[required]'),'Dasar pribadi');
 await click('Konfirmasi persetujuan pribadi');
 check(window.request.p_items.grantId==='mandat'&&window.request.p_action==='approve_personal','Mandat potongan');
 await click('Saldo dan jadwal');
 check(has('KB-1')&&document.documentElement.scrollWidth<=innerWidth+1,'Saldo potongan');
 window.refunds={employees:[employee],branches:[branch],records:[],catalog:[{code:'DINAS_INAP',name:'Penginapan',revision:1}]};
 root.render(<ThemeProvider theme={theme}><VariableAllowances key="refund" refund/></ThemeProvider>);
 await wait();await click('Buat usulan');
 const receiptPanel=document.querySelector('[role=dialog]');
 receiptPanel.querySelector('[role=combobox]').dispatchEvent(new MouseEvent('mousedown',{bubbles:true,button:0}));
 await wait();document.querySelector('[role=option]').click();await wait();
 for(const [key,val] of Object.entries({ref:'ST-1',date:'2026-01-03',vendor:'Hotel',assignment:'Tugas 1',purpose:'Dinas',actual:'350000',eligible:'350000',advance:'0'}))await text(receiptPanel.querySelector('[name='+key+']'),val);
 receiptPanel.querySelector('input[type=checkbox]').click();await wait();
 await text(receiptPanel.querySelector('textarea[required]'),'Bukti TU');
 await click('Hitung penggantian');
 check(has('Penggantian di luar THP')&&receiptPanel.scrollWidth<=receiptPanel.clientWidth+1,'Pratinjau penggantian');
 await click('Ajukan ke Direktur');
 check(window.request.p_expected.input.verified&&!('p_scheme' in window.request),'Pengajuan penggantian');
 await click('Menunggu Direktur (1)');await click('Tinjau usulan Anda');
 await click('Setujui penggantian pribadi');
 check(find('Konfirmasi persetujuan pribadi').disabled,'Alasan penggantian wajib');
 await text(document.querySelector('[role=dialog] textarea[required]'),'Dasar pribadi');
 await click('Konfirmasi persetujuan pribadi');
 check(window.request.p_items.grantId==='mandat'&&window.request.p_action==='approve_personal','Mandat penggantian');
 await click('Rekap bukti');
 check(has('ST-1')&&document.documentElement.scrollWidth<=innerWidth+1,'Rekap penggantian');
 window.benefits={employees:[employee],branches:[branch],records:[],catalog:[{code:'F_MES',name:'Mes',revision:1}]};
 root.render(<ThemeProvider theme={theme}><VariableAllowances key="benefit" benefit/></ThemeProvider>);
 await wait();await click('Buat usulan');
 const benefitPanel=document.querySelector('[role=dialog]');
 benefitPanel.querySelector('[role=combobox]').dispatchEvent(new MouseEvent('mousedown',{bubbles:true,button:0}));
 await wait();document.querySelector('[role=option]').click();await wait();
 benefitPanel.querySelectorAll('[role=combobox]')[1].dispatchEvent(new MouseEvent('mousedown',{bubbles:true,button:0}));
 await wait();document.querySelectorAll('[role=option]')[2].click();await wait();
 for(const [key,val] of Object.entries({ref:'MES-1',end:'2026-01-31',description:'Mes A',proof:'SK 1',cost:'900000',units:'1',capacity:'3',unit:'malam',taxable:'0',taxProof:'Rujukan'}))await text(benefitPanel.querySelector('[name='+key+']'),val);
 benefitPanel.querySelector('input[type=checkbox]').click();await wait();
 await text(benefitPanel.querySelector('textarea[required]'),'Bukti TU');
 await click('Hitung manfaat');
 check(has('Masuk bruto PPh 21')&&benefitPanel.scrollWidth<=benefitPanel.clientWidth+1,'Pratinjau manfaat');
 await click('Ajukan ke Direktur');
 check(window.request.p_expected.input.verified&&!('p_scheme' in window.request),'Pengajuan manfaat');
 await click('Menunggu Direktur (1)');await click('Tinjau usulan Anda');
 await click('Setujui manfaat pribadi');
 check(find('Konfirmasi persetujuan pribadi').disabled,'Alasan manfaat wajib');
 await text(document.querySelector('[role=dialog] textarea[required]'),'Dasar pribadi');
 await click('Konfirmasi persetujuan pribadi');
 check(window.request.p_items.grantId==='mandat'&&window.request.p_action==='approve_personal','Mandat manfaat');
 await click('Rekap manfaat');
 check(has('MES-1')&&document.documentElement.scrollWidth<=innerWidth+1,'Rekap manfaat');
 window.periods={employees:[employee],branches:[branch],records:[]};
 root.render(<ThemeProvider theme={theme}><PayrollPeriods/></ThemeProvider>);
 await wait();await click('Atur jadwal');
 const cal=document.querySelector('[role=dialog]');
 const mm=document.querySelector('input[type=month]').value;
 await text(cal.querySelectorAll('input[type=date]')[0],mm+'-20');
 await text(cal.querySelectorAll('input[type=date]')[1],mm+'-25');
 await text(cal.querySelector('textarea[required]'),'Jadwal TU');
 await click('Simpan jadwal');await click('Periksa');
 const periodPanel=document.querySelector('[role=dialog]');
 check(find('Ajukan ke Direktur').disabled,'Blokir periode belum divalidasi');
 periodPanel.querySelector('[role=combobox]').dispatchEvent(new MouseEvent('mousedown',{bubbles:true,button:0}));
 await wait();document.querySelectorAll('[role=option]')[1].click();await wait();
 periodPanel.querySelector('input[type=checkbox]').click();await wait();
 await text(periodPanel.querySelector('textarea[required]'),'Data TU');
 await click('Validasi kelengkapan');
 check(has('Siap diajukan')&&periodPanel.scrollWidth<=periodPanel.clientWidth+1,'Pratinjau periode');
 await click('Ajukan ke Direktur');
 check(window.request.p_expected.input.absent.thr==='none'&&!('p_scheme' in window.request),'Pengajuan periode');
 await click('Menunggu Direktur (1)');await click('Tinjau usulan Anda');
 await click('Setujui validasi pribadi');
 check(find('Konfirmasi persetujuan pribadi').disabled,'Alasan periode wajib');
 await text(document.querySelector('[role=dialog] textarea[required]'),'Dasar pribadi');
 await click('Konfirmasi persetujuan pribadi');
 check(window.request.p_items.grantId==='mandat'&&window.request.p_action==='approve_personal','Mandat periode');
 await click('Riwayat');await click('Rincian');
 check(has('Validasi pribadi')&&has('Dasar pribadi')&&document.documentElement.scrollWidth<=innerWidth+1,'Audit periode');
 await click('Tutup');
 const thpLines='base fixed variable honor overtime thr bonus adjustment health employment tax_profile pph21 deduction refund benefit'.split(' ').map(kind=>({kind,state:'approved',sources:[],amount:kind==='base'?4000000:0,info:{employee:0,employer:0}}));
 const projection={total:4000000,gross:4000000,cuts:0,tax:0,taxReturn:0,allowance:0,adjustment:0,refund:0,other:0,ready:true,employer:0,noncash:0,benefitCost:0,cashWithRefund:4000000,parts:[],checks:{revision:1,lines:thpLines,payDate:mm+'-25',anchor:mm+'-01',total:15}};
 window.thp={employees:[{...employee,projection,previous:3500000},{...employee,id:'C',name:'Belum lengkap',projection:{issue:'Validasi periode belum disetujui.'}}],branches:[branch],records:[]};
 root.render(<ThemeProvider theme={theme}><ThpProjections/></ThemeProvider>);
 await wait();await click('Lihat kendala');check(has('Validasi periode belum disetujui.'),'Blokir tanpa validasi');await click('Tutup');
 await click('Buat usulan');
 const thpPanel=document.querySelector('[role=dialog]');
 check(has('THP bersih')&&has('Rp500.000')&&find('Ajukan ke Direktur').disabled,'Perbandingan THP');
 thpPanel.querySelector('input[type=checkbox]').click();await wait();
 await text(thpPanel.querySelector('textarea[required]'),'Bukti validasi');
 await click('Hitung ulang THP');
 check(has('THP dihitung ulang')&&thpPanel.scrollWidth<=thpPanel.clientWidth+1,'Pratinjau THP');
 await click('Ajukan ke Direktur');
 check(window.request.p_expected.total===4000000&&!('p_scheme' in window.request),'Pengajuan THP');
 await click('Menunggu Direktur (1)');await click('Tinjau usulan Anda');
 await click('Setujui THP pribadi');
 check(find('Konfirmasi persetujuan pribadi').disabled,'Alasan THP wajib');
 await text(document.querySelector('[role=dialog] textarea[required]'),'Dasar pribadi');
 await click('Konfirmasi persetujuan pribadi');
 check(window.request.p_items.grantId==='mandat'&&window.request.p_action==='approve_personal','Mandat THP');
 await click('Riwayat');await click('Rincian');
 check(has('THP pribadi')&&has('Dasar pribadi')&&document.documentElement.scrollWidth<=innerWidth+1,'Audit THP');
 await click('Tutup');
 window.thp.branches=[{...branch,canLock:true,lockId:null}];
 await click('Muat ulang');
 document.querySelector('[role=combobox]').dispatchEvent(new MouseEvent('mousedown',{bubbles:true,button:0}));
 await wait();document.querySelectorAll('[role=option]')[1].click();await wait();
 check(find('Kunci periode').disabled,'Blokir jika belum lengkap');
 window.thp.employees=window.thp.employees.slice(0,1);
 await click('Muat ulang');await click('Kunci periode');
 check(find('Konfirmasi penguncian').disabled,'Dasar penguncian wajib');
 await text(document.querySelector('[role=dialog] textarea[required]'),'Rekap final');
 await click('Konfirmasi penguncian');
 check(window.request.p_expected.A==='60'&&has('dikunci pada'),'Finalisasi THP');
 await click('Pegawai');check(!find('Koreksi'),'Koreksi terkunci');
 await click('Cetak rincian');await click('Pratinjau cetak');
 const paper=document.getElementById('hris-thp-print');
 check(paper.textContent.includes('THP bersih')&&!paper.textContent.includes('Dasar pribadi')&&!paper.textContent.includes('Keputusan sumber'),'Cetak terpisah');
 window.print=()=>{window.printed=true;};
 await click('Cetak / PDF');check(window.printed,'Cetak THP');
 await click('Tutup');check(!document.getElementById('hris-thp-print'),'Tutup cetak');
 root.render(<ThemeProvider theme={theme}><PayrollBudget/></ThemeProvider>);
 await wait();
 check(has('Anggaran belum lengkap')&&has('Subtotal biaya')&&has('Rp4.650.000')&&has('Belum dikunci'),'Rekap parsial');
 await click('Cabang Utama');
 check(has('+Rp150.000')&&!has('Anggaran belum lengkap')&&has('Total biaya'),'Pembanding cabang');
 check(document.documentElement.scrollWidth<=innerWidth+1,'Lebar rekap anggaran');
 await click('Tampilkan semua cabang');await click('Cabang Kedua');
 check(has('Belum ada biaya')&&!has('Rp4.650.000'),'Cabang terbuka tanpa subtotal');
 window.missing=true;await click('Muat ulang');
 check(has('Pasang SQL 62')&&!has('Rp4.650.000'),'Migrasi rekap belum tersedia');
 window.missing=false;
 root.render(<ThemeProvider theme={theme}><PayrollReport/></ThemeProvider>);
 await wait();
 const chooseBranch=async i=>{
   document.querySelector('[role=combobox]').dispatchEvent(new MouseEvent('mousedown',{bubbles:true,button:0}));
   await wait();document.querySelectorAll('[role=option]')[i].click();await wait();
 };
 await chooseBranch(2);
 check(has('Periode THP cabang ini belum dikunci')&&!find('Cetak laporan resmi'),'Tolak laporan sebelum dikunci');
 await chooseBranch(1);
 if(location.search==='?print'){await click('Cetak laporan resmi');return;}
 check(has('Rp4.650.000')&&find('Uji')&&!document.querySelector('.hris-paper'),'Rincian tanpa kop');
 await click('Uji');check(has('THP bersih')&&document.querySelector('[role=dialog]'),'Rincian satu pegawai');await click('Tutup');
 await text(document.querySelector('input[type=text]'),'Lain');
 check(has('Pegawai tidak ditemukan')&&!find('Cetak laporan resmi'),'Cegah cetak hasil parsial');
 await click('Hapus pencarian untuk mencetak seluruh cabang');
 check(document.documentElement.scrollWidth<=innerWidth+1,'Lebar laporan payroll');
 await click('Cetak laporan resmi');
 const doc=document.querySelector('#hris-report-print');
 check(doc?.querySelectorAll('img').length===2&&doc.textContent.includes('Total cabang')&&window.reportReads===2,'Kop dan pemeriksaan ulang');
 check(!find('Cetak A4 / PDF').disabled,'Gambar kop dimuat');
 window.printed=false;await click('Cetak A4 / PDF');check(window.printed,'Cetak laporan');
 await click('Tutup');check(!document.querySelector('.hris-paper'),'Hapus kop setelah cetak');
 window.missing=true;await click('Muat ulang');check(has('Pasang SQL 63')&&!find('Uji'),'Data rahasia dibersihkan');
 window.missing=false;
 root.render(<ThemeProvider theme={theme}><StaffingBudget year={2029}/></ThemeProvider>);
 await wait();
 check(has('Rp8.500.000')&&has('Rp3.000.000')&&has('11 bulan belum lengkap'),'Anggaran tahunan');
 await click('Revisi asumsi');
 const budgetModal=document.querySelector('[role=dialog]');
 await text(budgetModal.querySelector('textarea[required]'),'Dasar revisi');
 await click('Simpan asumsi');
 check(window.request.p_revision===1&&window.request.p_inputs.recruit===500000&&has('Asumsi disimpan.'),'Revisi asumsi');
 check(document.documentElement.scrollWidth<=innerWidth+1,'Lebar anggaran manpower');
 window.missing=true;await click('Muat ulang');check(has('Pasang SQL 64')&&!has('Rp8.500.000'),'Tutup data upah');
}
run().then(()=>document.title='PASS').catch(e=>document.title='FAIL '+e.message);
`;

await build({
  stdin: { contents: script, loader: 'jsx', resolveDir: process.cwd() },
  bundle: true,
  loader: { '.png':'dataurl' },
  jsx: 'automatic',
  define: { 'process.env.NODE_ENV': '"production"' },
  alias: { src: join(process.cwd(), 'src') },
  outfile: join(dir, 'test.js'),
  plugins: [
    {
      name: 'isolated',
      setup(api) {
        api.onResolve(
          { filter: /^src\/(lib\/supabase|components\/iconify|components\/loading-screen|layouts\/dashboard)$/ },
          (args) => ({ path: args.path, namespace: 'stub' })
        );
        api.onLoad({ filter: /.*/, namespace: 'stub' }, () => ({
          contents: `
 export const LoadingScreen=()=>null;
 export const Iconify=()=>null;
 export const DashboardContent=({children})=>children;
 export async function hrisRpc(name,p){
   if(window.missing)throw new Error('missing',{cause:{code:'PGRST202'}});
   if(name==='hris_staffing_budget')return {year:p.p_year,branches:[{id:'B',name:'Utama'}],
     allocations:[{month:'2029-07-01',employee:'A',role:'Guru',hours:40,branch:'B',source:'locked',cost:3000000}],
     additions:[{id:'usulan',month:'2029-07-01',branch:'B',role:'Guru',seats:1,linked:0,quantity:1,revision:1,editable:true,
       assumptions:{region:'Kab. Purworejo',thrMonth:4,thr:4000000,allowance:800000,bpjs:200000,recruit:500000,basis:'Simulasi'},
       rate:{grade:'G2',version:1,midpoint:4000000},wage:5000000,recruitment:500000}]};
   if(name==='hris_save_staffing_budget'){window.request=p;return 2;}
   if(name==='hris_payroll_report'&&p.p_branch==='B'){
     window.reportReads=(window.reportReads||0)+1;
     const r={employee:'A',name:'Uji',gross:4000000,thp:3800000,cost:4650000,employer:450000,facilities:200000,cuts:200000,taxReturn:0,previous:null,refund:0,fixed:4000000,extra:0,allowance:0,adjustment:0,bpjs:150000,tax:50000,other:0};
     const rows=location.search==='?print'?Array.from({length:24},(_,i)=>({...r,name:'Pegawai Contoh '+(i+1),employee:String(i)})):[r];
     return {month:p.p_month,branch:'B',name:'Cabang Utama',lockId:'61',lockedAt:new Date().toISOString(),rows,gross:r.gross*rows.length,thp:r.thp*rows.length,cost:r.cost*rows.length,cuts:r.cuts*rows.length,taxReturn:0};
   }
   if(name==='hris_payroll_budget'){
     const b={id:'B',name:'Cabang Utama',branches:1,included:1,employees:1,fixed:4000000,extra:0,allowance:0,adjustment:0,gross:4000000,employer:450000,facilities:200000,total:4650000,thp:3800000,previous:4500000};
     return {month:p.p_month,branches:[b,{id:'C',name:'Cabang Kedua',branches:1,included:0,total:null}],summary:{...b,branches:2,previous:null}};
   }
   if(name==='hris_payroll_catalog')return {...window.catalog};
   if(['hris_fixed_action','hris_variable_action','hris_honor_action','hris_thr_action','hris_overtime_action','hris_bonus_action','hris_adjustment_action'].includes(name)&&p.p_action==='approve_personal'){
     window.request=p;
     const w=name==='hris_overtime_action'?window.ot:name==='hris_bonus_action'?window.bonuses:window[name.split('_')[1]];
     return {...w,records:[{...w.records[0],status:'approved',personalApproved:true,selfApproved:true,selfApprovalReason:p.p_reason,personalGrantId:null}]};
   }
   if(name==='hris_fixed_workspace')return {...window.fixed};
   if(name==='hris_deduction_workspace')return {...window.ded,month:p.p_month};
   if(name==='hris_deduction_action'){
     window.request=p;
     if(p.p_action==='preview')return {input:p.p_items,total:1000000,limited:1000000,third:0,availableAfter:700000,limit:1000000,source:{max:2000000},lines:[{...p.p_items.lines[0],amount:1000000,remaining:500000,lastAmount:500000}]};
     const record=p.p_action==='submit'?{id:'56',name:'Uji',employee:'A',branch:'B',status:'proposed',revision:1,ownProposal:true,recipientConflict:true,personalGrantId:'mandat',items:p.p_expected,total:p.p_expected.total,basis:p.p_basis}:{...window.ded.records[0],status:'approved',personalGrantId:null,selfApproved:true,personalApproved:true,selfApprovalReason:p.p_reason};
     window.ded={...window.ded,month:p.p_month,records:[record]};
     return {...window.ded};
   }
   if(name==='hris_refund_workspace')return {...window.refunds,month:p.p_month};
   if(name==='hris_refund_action'){
     window.request=p;
     if(p.p_action==='preview')return {input:p.p_items,total:350000,actual:350000,eligible:350000,advance:0,excess:0,lines:[{ref:p.p_items.lines[0].ref,amount:350000,excess:0}]};
     const record=p.p_action==='submit'?{id:'57',name:'Uji',employee:'A',branch:'B',status:'proposed',revision:1,ownProposal:true,recipientConflict:true,personalGrantId:'mandat',items:p.p_expected,total:p.p_expected.total,basis:p.p_basis}:{...window.refunds.records[0],status:'approved',personalGrantId:null,selfApproved:true,personalApproved:true,selfApprovalReason:p.p_reason};
     window.refunds={...window.refunds,month:p.p_month,records:[record]};
     return {...window.refunds};
   }
   if(name==='hris_benefit_workspace')return {...window.benefits,month:p.p_month};
   if(name==='hris_benefit_action'){
     window.request=p;
     if(p.p_action==='preview')return {input:p.p_items,total:300000,value:300000,taxable:0,lines:[{ref:p.p_items.lines[0].ref,cost:300000,value:300000,taxable:0,pool:{mode:'shared',cost:900000,unit:'malam',capacity:3},units:1}]};
     const record=p.p_action==='submit'?{id:'58',name:'Uji',employee:'A',branch:'B',status:'proposed',revision:1,ownProposal:true,recipientConflict:true,personalGrantId:'mandat',items:p.p_expected,total:p.p_expected.total,basis:p.p_basis}:{...window.benefits.records[0],status:'approved',personalGrantId:null,selfApproved:true,personalApproved:true,selfApprovalReason:p.p_reason};
     window.benefits={...window.benefits,month:p.p_month,records:[record]};
     return {...window.benefits};
   }
   if(name==='hris_thp_workspace')return {...window.thp,month:p.p_month};
   if(name==='hris_lock_thp_period'){
     window.request=p;
     return {...window.thp,branches:[{...window.thp.branches[0],draft:false,lockId:'61',lockedAt:new Date().toISOString()}]};
   }
   if(name==='hris_thp_print'&&p.p_lock==='61'&&p.p_employee==='A')
     return {name:'Uji',branch:'Cabang uji',id:'60',month:window.thp.month,lockedAt:new Date().toISOString(),items:window.thp.employees[0].projection};
   if(name==='hris_thp_action'){
     window.request=p;
     if(p.p_action==='preview')return {...window.thp.employees[0].projection,input:p.p_items};
     const record=p.p_action==='submit'?{id:'60',name:'Uji',employee:'A',branch:'B',status:'proposed',revision:1,ownProposal:true,recipientConflict:true,personalGrantId:'mandat',items:p.p_expected,total:p.p_expected.total,basis:p.p_basis}:{...window.thp.records[0],status:'approved',personalGrantId:null,selfApproved:true,personalApproved:true,selfApprovalReason:p.p_reason};
     window.thp={...window.thp,month:p.p_month,records:[record]};
     return {...window.thp};
   }
   if(name==='hris_period_workspace')return {...window.periods,month:p.p_month};
   if(name==='hris_period_schedule'){
     const calendar={revision:1,cutoff:p.p_cutoff,payDate:p.p_pay_date};
     const checks={...calendar,total:1,lines:[{kind:'base',state:'approved',sources:[],amount:4000000,info:{}},{kind:'thr',state:'unknown',sources:[],info:{}}]};
     window.periods={month:p.p_month,records:[],employees:[{...window.periods.employees[0],checks}],branches:[{...window.periods.branches[0],calendar}]};
     return {...window.periods};
   }
   if(name==='hris_period_action'){
     window.request=p;
     if(p.p_action==='preview')return {...window.periods.employees[0].checks,input:p.p_items,total:2,ready:p.p_items.verified&&p.p_items.absent.thr==='none'};
     const record=p.p_action==='submit'?{id:'59',name:'Uji',employee:'A',branch:'B',status:'proposed',revision:1,ownProposal:true,recipientConflict:true,personalGrantId:'mandat',items:p.p_expected,total:p.p_expected.total,basis:p.p_basis}:{...window.periods.records[0],status:'approved',personalGrantId:null,selfApproved:true,personalApproved:true,selfApprovalReason:p.p_reason};
     window.periods={...window.periods,records:[record]};
     return {...window.periods};
   }
   if(name==='hris_tax_workspace')return {...window.tax,month:p.p_month};
   if(name==='hris_tax_action'){
     window.request=p;
     if(p.p_action==='preview')return p.p_scheme==='tax_profile'?{input:p.p_items,total:54000000,category:'A'}:{input:p.p_items,masters:[],source:{lines:[]},status:'TK/0',method:'gross',category:'A',gross:10000000,deduction:0,rate:2,total:200000,allowance:0};
     const record=p.p_action==='submit'?{id:'55',name:'Uji',employee:'A',branch:'B',status:'proposed',revision:1,ownProposal:true,recipientConflict:true,personalGrantId:'mandat',items:p.p_expected,total:p.p_expected.total,basis:p.p_basis}:{...window.tax.records[0],status:'approved',personalGrantId:null,selfApproved:true,personalApproved:true,selfApprovalReason:p.p_reason};
     window.tax={...window.tax,month:p.p_month,records:[record]};
     return {...window.tax};
   }
   if(name==='hris_bpjs_workspace')return {...window.bpjs,month:p.p_month};
   if(name==='hris_bpjs_action'){
     window.request=p;
     if(p.p_action==='preview')return {input:p.p_items,employee:40000,employer:160000,source:{salary:4000000,fixed:0},lines:[{code:'TEST',revision:1,name:'Program uji',base:4000000,rate:1,amount:40000}]};
     const record=p.p_action==='submit'?{id:'54',name:'Uji',employee:'A',branch:'B',status:'proposed',revision:1,ownProposal:true,recipientConflict:true,personalGrantId:'mandat',items:p.p_expected,total:200000,basis:p.p_basis}:{...window.bpjs.records[0],status:'approved',personalGrantId:null,selfApproved:true,personalApproved:true,selfApprovalReason:p.p_reason};
     window.bpjs={...window.bpjs,month:p.p_month,records:[record]};
     return {...window.bpjs};
   }
   if(name==='hris_adjustment_workspace'){
     window.adjustment.month=p.p_month;
     return {...window.adjustment};
   }
   if(name==='hris_adjustment_options'){
     return [{name:'Wali kelas',code:'WALI',canProrate:true,parts:[{id:'a',from:p.p_origin,to:p.p_origin.slice(0,8)+'29',revision:2,amount:290000,prorate:'yes',kind:'fixed'}]}];
   }
   if(name==='hris_adjustment_action'){
     window.request=p;
     const old=window.adjustment.records[0];
     const record=p.p_action==='approve_self'?{...old,status:'approved',selfApproved:true,selfApprovalReason:p.p_reason,canApproveOwn:false}:{
       id:'53',employee:'A',branch:'B',name:'Uji',revision:p.p_revision+1,total:-50000,basis:p.p_basis,updated:new Date().toISOString(),
       items:p.p_items.map(x=>({...x,original:290000,amount:x.target-290000})),status:p.p_action==='submit'?'proposed':'draft'};
     window.adjustment={...window.adjustment,records:[record]};
     return {...window.adjustment};
   }
   if(name==='hris_bonus_workspace'){
     window.bonuses.month=p.p_month;
     return {...window.bonuses};
   }
   if(name==='hris_bonus_action'){
     window.request=p;
     const old=window.bonuses.records[0];
     const record=p.p_action==='approve_self'?{...old,status:'approved',selfApproved:true,selfApprovalReason:p.p_reason,canApproveOwn:false}:{
       id:'48',employee:'A',branch:'B',name:'Uji',revision:p.p_revision+1,total:300000,basis:p.p_basis,updated:new Date().toISOString(),
       items:p.p_items.map((x,i)=>({...x,...window.bonuses.catalog[i],amount:x.rate})),
       status:p.p_action==='submit'?'proposed':'draft'};
     window.bonuses={...window.bonuses,records:[record]};
     return {...window.bonuses};
   }
   if(name==='hris_thr_workspace'){
     window.thr.year=p.p_year;
     window.thr.cycle=p.p_cycle;
     return {...window.thr};
   }
   if(name==='hris_thr_action'){
     window.request=p;
     if(p.p_action==='preview') return {input:p.p_input,component:window.thr.catalog[0],base:4000000,fixed:0,wage:4000000,
       registered:'2027-09-01',cutoff:'2028-03-01',deadline:'2028-02-23',payDate:'2028-02-23',months:6,days:0,amount:2000000,minimum:2000000,extra:0};
     const old=window.thr.records[0];
     const record=['approve','approve_self'].includes(p.p_action)?{...old,status:'approved',canDecide:false,canApproveOwn:false}:{
       id:'thr',revision:1,status:'proposed',canDecide:true,employee:'A',branch:'B',name:'Uji',
       basis:p.p_basis,total:2000000,details:p.p_expected};
     window.thr={...window.thr,records:[record]};
     return {...window.thr};
   }
   if(name==='hris_overtime_workspace'){
     window.ot.month=p.p_month;
     return {...window.ot};
   }
   if(name==='hris_overtime_action'){
     window.request=p;
     const old=window.ot.records[0];
     const record=['approve','approve_self'].includes(p.p_action)?{...old,status:'approved',canDecide:false,canApproveOwn:false}:{
       id:'ot',revision:1,status:'proposed',canDecide:true,employee:'A',branch:'B',name:'Uji',
       basis:p.p_basis,total:70000,items:p.p_items.map(x=>({...x,name:'Upah lembur',minutes:120,base:3000000,fixed:460000,amount:70000}))};
     window.ot={...window.ot,records:[record]};
     return {...window.ot};
   }
   if(name==='hris_honor_workspace'){
     window.honor.month=p.p_month;
     return {...window.honor};
   }
   if(name==='hris_honor_action'){
     window.request=p;
     const old=window.honor.records[0];
     const record={id:'3',employee:'A',branch:'B',name:'Uji',revision:p.p_revision+1,total:100000,
       basis:p.p_basis||old?.basis,updated:new Date().toISOString(),
       items:p.p_items?.map(x=>({...x,...window.honor.catalog[0],amount:100000}))||old.items,
       status:{save:'draft',submit:'proposed',approve:'approved',approve_self:'approved'}[p.p_action]};
     window.honor={...window.honor,records:[record]};
     return {...window.honor};
   }
   if(name==='hris_variable_workspace'){
     if(window.variable.month&&window.variable.month!==p.p_month)window.variable.records=[];
     window.variable.month=p.p_month;
     return {...window.variable};
   }
   if(name==='hris_variable_action'){
      window.request=p;
      const old=window.variable.records[0];
      const record={id:'2',employee:'A',branch:'B',name:'Uji',revision:p.p_revision+1,total:150000,
        basis:p.p_basis||old?.basis,updated:new Date().toISOString(),
        items:p.p_items?.map(x=>({...x,method:'shift',frequency:'monthly',amount:150000,name:'Piket malam'}))||old.items,
        status:{save:'draft',submit:'proposed',approve:'approved',approve_self:'approved'}[p.p_action]};
      window.variable={...window.variable,records:[record]};
      return {...window.variable};
   }
   if(name==='hris_fixed_action'){
     window.request=p;
     const old=window.fixed.records[0];
     const record={id:'1',employee:'A',branch:'B',name:'Uji',revision:p.p_revision+1,
       from:p.p_from||old?.from,basis:p.p_basis||old?.basis,total:120000,
       status:{save:'draft',submit:'proposed',approve:'approved',approve_self:'approved'}[p.p_action],
       items:[{code:'WALI',revision:2,name:'Wali kelas',amount:120000,method:'amount'}]};
     window.fixed={...window.fixed,records:[record]};
     return {...window.fixed};
   }
   if(name==='hris_ssu_salary_form')return {history:[],revision:0,allowances:window.fixed.records};
   if(name==='hris_ssu_salary_from_payroll'){
     window.request=p;
     return p.p_action==='preview'?{recommended:3000000,components:{registered:120000,allowanceId:'1',minimum:3000000}}:{submitted:true};
   }
   if(name!=='hris_save_payroll_component'||!window.catalog.manage)throw Error(name);
   if(window.fail)throw Error('Versi berubah');
   const {p_code:code,p_action:action,p_revision:revision,p_definition:definition}=p;
   if(revision!==window.writes)throw Error('Revisi salah');
   const last=window.catalog.items[0];
   const row={code,revision:revision+1,definition:definition||last.definition,archived:action==='archive',id:++window.writes,recorded_at:new Date().toISOString()};
   window.catalog={...window.catalog,items:[row,...window.catalog.items]};
   return {...window.catalog};
 }`,
        }));
      },
    },
  ],
});
const page = join(dir, 'test.html');
writeFileSync(
  page,
  `<!doctype html><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="connect-src 'none'"><title>Waiting</title><div id="root"></div><script src="./test.js"></script>`
);
const pdf = process.env.HRIS_REPORT_PDF;
for (const width of pdf ? [1280] : [1280, 390]) {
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
      '--virtual-time-budget=530000',
      ...(pdf ? ['--no-pdf-header-footer', '--print-to-pdf=' + pdf] : ['--dump-dom']),
      pathToFileURL(page).href + (pdf ? '?print' : ''),
    ],
    { encoding: 'utf8', windowsHide: true, timeout: 90000, maxBuffer: 8000000 }
  );
  if (r.error) throw r.error;
  if (pdf) {
    assert.equal(r.status, 0);
    console.log(pdf);
    continue;
  }
  const result = r.stdout.match(/<title>(.*?)<\/title>/)?.[1];
  assert.equal(result, 'PASS', result || r.stderr.slice(-400));
  console.log('Payroll 39–64 termasuk anggaran manpower ' + width + ' OK');
}
