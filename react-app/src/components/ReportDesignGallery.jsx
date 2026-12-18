import { useEffect, useState } from 'react';
import * as pdfjsLib from 'pdfjs-dist';
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { REPORT_DESIGNS } from '../report-designs/registry.js';
import { createClassicTemplate } from '../utils/reportTemplateSchema.js';
import { generatePdfBlob } from '../utils/reportPdfGenerator.jsx';

pdfjsLib.GlobalWorkerOptions.workerSrc=workerUrl;
function levelKey(level){const value=String(level||'').toLowerCase();return value.includes('nursery')?'nursery':value.includes('primary')?'primary':/secondary|jss|sss|junior|senior/.test(value)?'secondary':null;}
const CACHE_PREFIX='nextech-report-design-thumb-v1:';

export function createDesignSampleData(design,schoolLogo=null) {
  const nursery=design.id==='nursery-ratings';
  const subjects=Array.from({length:10},(_,index)=>({
    id:'sample-'+index,subject:['English Language','Mathematics','Basic Science','Social Studies','Computer Studies','Civic Education','Agricultural Science','Creative Arts','Physical Education','Home Economics'][index],
    ca1:8,ca2:9,ca3:8,exam:60,total:85,grade:'A',remark:'Excellent',subjectPosition:index+1,classAverage:78,
  }));
  return {
    school:{name:'SAMPLE SCHOOL',motto:'Learning with purpose',address:'School address · Nigeria',phone:'0800 000 0000',logoUrl:schoolLogo},
    student:{name:'Amina Bello',admissionNo:'SAMPLE-001',gender:'Female',className:nursery?'Nursery 2':'Primary 4',level:nursery?'Nursery':'Primary'},
    term:'First Term',session:'2026-2027',dateIssued:'2026-12-18',
    subjects:nursery?[]:subjects,
    learningAreas:nursery?[
      {id:'la1',learningArea:'Language and Literacy',grade:'A',remark:'Excellent'},
      {id:'la2',learningArea:'Numeracy',grade:'A',remark:'Very Good'},
      {id:'la3',learningArea:'Creative Expression',grade:'B',remark:'Good'},
      {id:'la4',learningArea:'Physical Development',grade:'A',remark:'Excellent'},
    ]:[],
    summary:{subjectsOffered:nursery?4:10,subjectsWithResults:nursery?4:10,passed:10,failed:0,overallTotal:850,maximumTotal:1000,average:85,grade:'A'},
    classPosition:3,classSize:28,promotion:'Promoted',
    attendance:{opened:60,present:58,late:1,absent:2,percent:96.7,status:'Satisfactory'},
    gradeKey:[{range:'80–100',grade:'A',label:'Excellent'},{range:'70–79',grade:'B',label:'Very Good'},{range:'60–69',grade:'C',label:'Good'},{range:'50–59',grade:'D',label:'Credit'},{range:'40–49',grade:'E',label:'Pass'},{range:'0–39',grade:'F',label:'Fail'}],
    development:{
      settings:{ratingScale:[{score:5,label:'Excellent'},{score:4,label:'Very Good'},{score:3,label:'Good'},{score:2,label:'Fair'},{score:1,label:'Needs Improvement'}],
        affectiveTraits:[{id:'punctuality',label:'Punctuality'},{id:'cooperation',label:'Cooperation'}],
        psychomotorTraits:[{id:'handwriting',label:'Handwriting'},{id:'sports',label:'Sports'}]},
      ratings:{affective:{punctuality:5,cooperation:4},psychomotor:{handwriting:4,sports:5}},
    },
    teacherComment:'A promising learner who participates actively and completes assigned work.',
    headTeacherComment:'Keep up the excellent effort.',
    principalComment:'Well done. Continue to aim high.',
    signatures:{teacherName:'Class Teacher',principalName:'Head Teacher'},
  };
}

async function renderThumbnail(design,schoolLogo) {
  const template=createClassicTemplate();
  template.designId=design.id;
  template.theme={...design.theme};
  template.page={...template.page,fontFamily:design.fontFamily,margin:26};
  const sectionsById=new Map(template.sections.map(section=>[section.id,section]));
  template.sections=design.defaultSections.map(id=>sectionsById.get(id)).filter(Boolean);
  const table=template.sections.find(section=>section.type==='table');
  if(table && design.id==='nigerian-dense')table.columns=['no','subject','ca1','ca2','exam','total','grade','subjectPosition','remark'].map(id=>({id,required:['subject','total','grade'].includes(id)}));
  if(table && design.id==='nursery-ratings')table.columns=['subject','total','grade','remark'].map(id=>({id,required:['subject','total','grade'].includes(id)}));
  const blob=await generatePdfBlob(template,[createDesignSampleData(design,schoolLogo)]);
  const pdf=await pdfjsLib.getDocument({data:new Uint8Array(await blob.arrayBuffer())}).promise;
  const page=await pdf.getPage(1);
  const viewport=page.getViewport({scale:0.62});
  const canvas=document.createElement('canvas');
  canvas.width=Math.ceil(viewport.width);
  canvas.height=Math.ceil(viewport.height);
  const context=canvas.getContext('2d',{alpha:false});
  await page.render({canvasContext:context,viewport,background:'#ffffff'}).promise;
  const image=canvas.toDataURL('image/jpeg',0.78);
  page.cleanup();
  await pdf.destroy();
  return image;
}

export default function ReportDesignGallery({selectedId,availableLevels=[],schoolLogo=null,onPreview,onUse,onCustomize,onSetDefault,fixed=false}) {
  const [thumbnails,setThumbnails]=useState({});
  const [errors,setErrors]=useState({});
  const [generating,setGenerating]=useState(true);

  useEffect(()=>{
    let active=true;
    async function load() {
      for(const design of REPORT_DESIGNS) {
        const logoKey=schoolLogo?String(schoolLogo.length)+':'+String(schoolLogo).slice(0,24)+':'+String(schoolLogo).slice(-24):'no-logo';
        const cacheKey=CACHE_PREFIX+design.id+':'+logoKey+':'+JSON.stringify([design.theme,design.blockVariants,design.defaultSections]);
        let cached=null;
        try{cached=sessionStorage.getItem(cacheKey);}catch{}
        if(cached){if(active)setThumbnails(old=>({...old,[design.id]:cached}));continue;}
        try{
          const image=await renderThumbnail(design,schoolLogo);
          try{sessionStorage.setItem(cacheKey,image);}catch{}
          if(active)setThumbnails(old=>({...old,[design.id]:image}));
        }catch(error){
          if(active)setErrors(old=>({...old,[design.id]:error?.message||'Thumbnail unavailable'}));
        }
      }
      if(active)setGenerating(false);
    }
    load();
    return()=>{active=false;};
  },[schoolLogo]);

  return <section className="mb-5 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm" id="report-design-gallery">
    <div className="mb-4"><h2 className="text-lg font-bold">Report Card Designs</h2><p className="mt-1 text-sm text-slate-500">Choose a visual preset. Your report data and editable sections remain separate from the design.</p></div>
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
      {REPORT_DESIGNS.map(design=><article key={design.id} className={'overflow-hidden rounded-xl border '+(selectedId===design.id?'border-emerald-500 ring-2 ring-emerald-100':'border-slate-200')}>
        <div className="flex min-h-48 items-center justify-center bg-slate-100 p-3">
          {thumbnails[design.id]?<img src={thumbnails[design.id]} alt={design.name+' report-card thumbnail'} className="max-h-56 w-auto rounded bg-white shadow"/>:
            <div className="w-full max-w-[190px] rounded border bg-white p-3 shadow-sm"><div className="h-4 rounded" style={{backgroundColor:design.theme.headerFill}}/><div className="mt-2 h-2 w-3/4 rounded" style={{backgroundColor:design.theme.accent}}/><div className="mt-2 h-16 border" style={{borderColor:design.theme.border,backgroundColor:design.theme.zebra}}/><div className="mt-2 h-3 rounded" style={{backgroundColor:design.theme.accent2}}/>{errors[design.id]?<p className="mt-2 text-center text-[10px] text-slate-500">Preview unavailable</p>:<p className="mt-2 text-center text-[10px] text-slate-400">{generating?'Generating preview…':'Preview'}</p>}</div>}
        </div>
        <div className="p-3"><div className="flex items-start justify-between gap-2"><h3 className="font-semibold">{design.name}</h3>{selectedId===design.id?<span className="rounded-full bg-emerald-50 px-2 py-1 text-[10px] font-semibold text-emerald-700">Selected</span>:null}</div>
          <p className="mt-1 min-h-10 text-xs text-slate-500">{design.description}</p>
          <div className="mt-2 flex flex-wrap gap-1">{design.levels.map(level=><span key={level} className="rounded-full bg-slate-100 px-2 py-1 text-[10px] capitalize text-slate-600">{level}</span>)}</div>
          <div className="mt-3 grid grid-cols-3 gap-1"><button type="button" onClick={()=>onPreview(design)} className="min-h-11 rounded-lg border border-slate-300 px-2 text-[11px] font-semibold">Preview</button><button type="button" onClick={()=>onUse(design)} className="min-h-11 rounded-lg bg-emerald-700 px-2 text-[11px] font-semibold text-white">Use</button><button type="button" onClick={()=>onCustomize(design)} className="min-h-11 rounded-lg border border-slate-300 px-2 text-[11px] font-semibold">Customize</button></div>
          <div className="mt-2 grid grid-cols-3 gap-1">{availableLevels.filter(level=>design.levels.includes(levelKey(level))).map(level=><button type="button" key={level} onClick={()=>onSetDefault(design,level)} className="min-h-11 rounded-lg border border-slate-200 px-1 text-[10px] font-medium text-slate-600">Default: {level}</button>)}</div>
        </div>
      </article>)}
    </div>
  </section>;
}
