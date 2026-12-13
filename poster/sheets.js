// A project owns each worksheet once. Template defaults and page exceptions
// reference its index, so edits are shared and images aren't serialized twice.
(() => {
  'use strict';
  const templates = ['ranking','detail','cover','bars','blank'];
  const valid = (i,n) => Number.isInteger(i) && i>=0 && i<n;
  const key = (template,page) => template+':'+page;
  function attach(project, saved, cleanRows) {
    const book = {sheets:[], defaultSheet:0, templates:{}, pages:{}, positions:{}};
    if (saved) {
      if (!Array.isArray(saved.sheets) || !saved.sheets.length) throw Error('项目工作表无效');
      book.sheets = saved.sheets.map(s=>({name:String(s.name).slice(0,150),rows:cleanRows(s.rows)}));
      const ok = n=>valid(n,book.sheets.length);
      if (ok(saved.defaultSheet)) book.defaultSheet=saved.defaultSheet;
      for (const t of templates) {
        if (ok(saved.templates?.[t])) book.templates[t]=saved.templates[t];
        if (valid(saved.positions?.[t],300)) book.positions[t]=saved.positions[t];
        for (let i=0;i<300;i++) {
          const k=key(t,i), v=saved.pages?.[k];
          if (v && ok(v.sheet) && valid(v.start,300)) book.pages[k]={sheet:v.sheet,start:v.start};
        }
      }
    } else {
      book.sheets.push({name:'原始数据',rows:project.rows});
      book.positions.detail=project.detail;
    }
    project.version=2;
    project.book=book;
    Object.defineProperty(project,'rows',{enumerable:false,configurable:true,
      get(){return book.sheets[this.route.sheet].rows;},
      set(rows){book.sheets[this.route.sheet].rows=rows;}
    });
    Object.defineProperty(project,'route',{enumerable:false,writable:true,value:null});
    activate(project,book.positions[project.template]||0);
    return project;
  }
  function activate(p,requested) {
    const {book,template:t}=p;
    const size= t==='detail'?1:t==='blank'?300:({wide:5,square:9,portrait:11})[p.ratio];
    const base=book.templates[t]??book.defaultSheet;
    let count=Math.max(1,Math.ceil(book.sheets[base].rows.length/size));
    for(const k of Object.keys(book.pages)) {
      const [name,page]=k.split(':');
      if(name===t) count=Math.max(count,Number(page)+1);
    }
    const page=Math.min(count-1,Math.max(0,requested));
    const override=book.pages[key(t,page)];
    const sheet=override?.sheet??base;
    const start=override ? Math.min(override.start,Math.max(0,book.sheets[sheet].rows.length-1)) : page*size;
    p.route={page,count,size,sheet,base,start,override};
    book.positions[t]=page;
    if(t==='detail') p.detail=start;
    return page;
  }
  function bind(p,scope,sheet,page=0,start=0) {
    const {book,template:t}=p;
    if(scope==='default') {
      book.defaultSheet=sheet;
    } else if(scope==='template') {
      if(sheet<0) delete book.templates[t];
      else book.templates[t]=sheet;
    } else {
      const k=key(t,page);
      if(sheet<0) delete book.pages[k];
      else book.pages[k]={sheet,start};
    }
    return activate(p,page);
  }
  function worksheets(XLSX,buffer) {
    const workbook=XLSX.read(buffer,{type:'array'});
    const list=[], skipped=[];
    for(const name of workbook.SheetNames) {
      const sheet=workbook.Sheets[name];
      try {
        if(!sheet?.['!ref']) throw Error('空表');
        const {s,e}=XLSX.utils.decode_range(sheet['!ref']);
        if(e.r-s.r>300 || e.c-s.c>=30) throw Error('超过 300 行数据或 30 列');
        const matrix=XLSX.utils.sheet_to_json(sheet,{header:1,raw:false,defval:'',blankrows:false});
        if(matrix.length<2) throw Error('缺少数据行');
        list.push({name,matrix});
      } catch(error) {skipped.push(name+'（'+error.message+'）');}
    }
    if(!list.length) throw Error('没有可用工作表。'+skipped.join('、'));
    return {list,skipped};
  }
  window.PosterSheets={attach,activate,bind,worksheets};
})();
