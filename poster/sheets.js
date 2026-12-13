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
      book.sheets = saved.sheets.map(s=>{
        const sheet={name:String(s.name).slice(0,150),rows:cleanRows(s.rows)};
        if(Array.isArray(s.noteHeaders)) {
          sheet.noteHeaders=s.noteHeaders.map(h=>String(h));
          sheet.hiddenHeaders=Array.isArray(s.hiddenHeaders)
            ? s.hiddenHeaders.filter(i=>valid(i,sheet.noteHeaders.length)) : [];
          sheet.noteOrder=Array.isArray(s.noteOrder)
            ? [...new Set(s.noteOrder.filter(i=>valid(i,sheet.noteHeaders.length)))] : [];
        }
        const cover=s.coverOptions;
        if(cover) {
          const positive=n=>Number.isSafeInteger(n) && n>0;
          sheet.coverOptions={
            limit:positive(cover.limit)?cover.limit:0,
            avatars:cover.avatars==='all'?'all':Array.isArray(cover.avatars)
              ? [...new Set(cover.avatars.filter(positive))] : 'leader'
          };
        }
        return sheet;
      });
      const ok = n=>valid(n,book.sheets.length);
      if (ok(saved.defaultSheet)) book.defaultSheet=saved.defaultSheet;
      for (const t of templates) {
        if (ok(saved.templates?.[t])) book.templates[t]=saved.templates[t];
        if (valid(saved.positions?.[t],Number.MAX_SAFE_INTEGER)) book.positions[t]=saved.positions[t];
      }
      for(const [k,v] of Object.entries(saved.pages||{})) {
        const [t,i]=k.split(':');
        if(templates.includes(t) && key(t,Number(i))===k && valid(Number(i),Number.MAX_SAFE_INTEGER)
          && v && ok(v.sheet) && valid(v.start,Number.MAX_SAFE_INTEGER)) {
          book.pages[k]={sheet:v.sheet,start:v.start};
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
    const limited=t==='cover' && book.sheets[base].coverOptions?.limit;
    let count=limited ? 1 : Math.max(1,Math.ceil(book.sheets[base].rows.length/size));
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
        // !ref can extend all the way to XFD1048576 due to formatting.
        // Read stored values in sheet order without allocating that rectangle.
        const byRow=new Map();
        for(const address of Object.keys(sheet||{})) {
          if(!/^[A-Z]+[1-9]\d*$/.test(address)) continue;
          const cell=sheet[address];
          if(cell?.v==null || cell.t==='z') continue;
          const value=XLSX.utils.format_cell(cell);
          if(!String(value).trim()) continue;
          const {r,c}=XLSX.utils.decode_cell(address);
          if(!byRow.has(r)) byRow.set(r,[]);
          byRow.get(r)[c]=value;
        }
        const matrix=Array.from(byRow.keys()).sort((a,b)=>a-b).map(r=>byRow.get(r));
        if(matrix.length<2) throw Error('缺少数据行');
        list.push({name,matrix});
      } catch(error) {skipped.push(name+'（'+error.message+'）');}
    }
    if(!list.length) throw Error('没有可用工作表。'+skipped.join('、'));
    return {list,skipped};
  }
  // Keep sparse columns sparse. Only the selected fields need to be read.
  function normalize(matrix) {
    const columns=new Set(), rows=[];
    for(const row of matrix) {
      let used=false;
      row.forEach((v,i)=>{
        if(!String(v??'').trim()) return;
        columns.add(i);
        used=true;
      });
      if(used) rows.push(row);
    }
    const header=rows.shift();
    if(!rows.length) throw Error('请在表头下添加至少一行数据。');
    const indices=Array.from(columns).sort((a,b)=>a-b);
    const headers=indices.map(i=>String(header[i]??'').trim()||'列 '+(i+1));
    return {headers,indices,rows};
  }
  window.PosterSheets={attach,activate,bind,worksheets,normalize};
})();
