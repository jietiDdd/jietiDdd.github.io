// A project owns each worksheet once. Template defaults and page exceptions
// reference its index, so edits are shared and images aren't serialized twice.
(() => {
  'use strict';
  const templates = ['ranking','overview','detail','cover','bars','blank'];
  const valid = (i,n) => Number.isInteger(i) && i>=0 && i<n;
  const key = (template,page) => template+':'+page;
  function rankOf(row,index) {
    const match=String(row.rank??'').normalize('NFKC').trim().match(/^(?:并列|並列)?\s*(?:第|#)?\s*(\d+)\s*(?:名|位)?$/);
    return Number(match?.[1])||index+1;
  }
  function overviewSettings(raw={}) {
    const positive=(n,fallback)=>Number.isSafeInteger(n)&&n>0?n:fallback;
    return {
      size:positive(raw.size,96),from:positive(raw.from,1),to:positive(raw.to,0),
      columns:[1,2,3,4,5,6].includes(raw.columns)?raw.columns:0,
      avatars:raw.avatars!==false,
      title:String(raw.title??'これまでの順位').slice(0,100),
      rankLabel:String(raw.rankLabel??'順位').slice(0,30),
      nameLabel:String(raw.nameLabel??'名前').slice(0,30)
    };
  }
  function attach(project, saved, cleanRows) {
    const book = {sheets:[], defaultSheet:0, templates:{}, pages:{}, positions:{},removed:{},overviewPages:{},reverse:{},overview:overviewSettings(saved?.overview||{})};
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
        if(saved.reverse?.[t]===true) book.reverse[t]=true;
        if (ok(saved.templates?.[t])) book.templates[t]=saved.templates[t];
        if (valid(saved.positions?.[t],Number.MAX_SAFE_INTEGER)) book.positions[t]=saved.positions[t];
      }
      const positive=n=>Number.isSafeInteger(n)&&n>0;
      for(const [k,v] of Object.entries(saved.overviewPages||{})) {
        if(!valid(Number(k),Number.MAX_SAFE_INTEGER)||String(Number(k))!==k) continue;
        if(positive(v?.size)) book.overviewPages[k]={size:v.size};
        else if(positive(v?.from)&&positive(v.to)&&v.to>=v.from)
          book.overviewPages[k]={from:v.from,to:v.to};
      }
      for(const [k,list] of Object.entries(saved.removed||{})) {
        const [name,index]=k.split(':');
        if(templates.includes(name)&&ok(Number(index))&&key(name,Number(index))===k&&Array.isArray(list))
          book.removed[k]=[...new Set(list.filter(i=>valid(i,Number.MAX_SAFE_INTEGER)))];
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
  // Only the view is reordered. Edits, pictures and fallback ranks keep source indices.
  function matching(rows,options) {
    const result=[];
    rows.forEach((row,index)=>{
      const rank=rankOf(row,index);
      if(rank>=options.from && (!options.to || rank<=options.to)) result.push(index);
    });
    return result;
  }
  // Count pages consume the next rows. An explicit interval anchors the
  // following automatic pages after its last entry in display order.
  function overviewRoute(book,base,requested) {
    const opts=book.overview, reverse=!!book.reverse.overview;
    const rows=book.sheets[base].rows;
    const order=matching(rows,opts);
    if(reverse) order.reverse();
    const special=new Set(Object.keys(book.overviewPages).map(Number));
    for(const k of Object.keys(book.pages))
      if(k.startsWith('overview:')) special.add(Number(k.split(':')[1]));
    let cursor=0, next=0, selected;
    function automatic(until) {
      if(requested>=next && requested<until) {
        const start=cursor+(requested-next)*opts.size;
        selected=order.slice(start,start+opts.size);
      }
      cursor=Math.min(order.length,cursor+(until-next)*opts.size);
      next=until;
    }
    for(const i of [...special].sort((a,b)=>a-b)) {
      automatic(i);
      const rule=book.overviewPages[i];
      const pinned=book.pages[key('overview',i)];
      const size=rule?.size||opts.size;
      if(rule?.from) {
        if(i===requested) {
          selected=matching(book.sheets[pinned?.sheet??base].rows,rule);
          if(reverse) selected.reverse();
        }
        if(!pinned || pinned.sheet===base) {
          const end=reverse?rule.from:rule.to;
          cursor=order.findLastIndex(index=>{
            const rank=rankOf(rows[index],index);
            return reverse?rank>=end:rank<=end;
          })+1;
        } else cursor+=size;
      } else {
        if(i===requested) {
          if(pinned) {
            const source=book.sheets[pinned.sheet].rows;
            const start=Math.min(pinned.start,Math.max(0,source.length-1));
            selected=matching(source,opts).filter(index=>index>=start).slice(0,size);
            if(reverse) selected.reverse();
          } else selected=order.slice(cursor,cursor+size);
        }
        cursor+=size;
      }
      next=i+1;
    }
    const count=Math.max(1,next+Math.ceil(Math.max(0,order.length-cursor)/opts.size));
    const page=Math.max(0,Math.min(count-1,requested));
    if(page!==requested) return overviewRoute(book,base,page);
    automatic(count);
    const override=book.pages[key('overview',page)];
    const sheet=override?.sheet??base;
    const rule=book.overviewPages[page];
    const indices=selected||[];
    return {page,count,base,sheet,override,indices,reverse,rule,
      size:rule?.from?Math.max(1,indices.length):rule?.size||opts.size,
      start:indices[0]??book.sheets[sheet].rows.length,total:order.length};
  }
  // Keep original page IDs for worksheet bindings, per-page rules and canvas layers.
  // Only the navigation and exported page numbers skip removed slots.
  function activate(p,requested) {
    resolvePage(p,requested);
    const {book,template,route}=p;
    const id=key(template,route.base);
    const list=book.removed[id]||[];
    let removed=list.filter(i=>i<route.count);
    if(removed.length===route.count) {
      book.removed[id]=list.filter(i=>i!==0);
      removed=removed.filter(i=>i!==0);
    }
    const sorted=removed.slice().sort((a,b)=>a-b);
    const slot=n=>{
      for(const skipped of sorted) {
        if(skipped>n) break;
        n++;
      }
      return n;
    };
    const visible=route.count-removed.length;
    const position=Math.min(visible-1,route.page-sorted.filter(i=>i<route.page).length);
    if(slot(position)!==route.page) resolvePage(p,slot(position));
    Object.assign(p.route,{slot,position,visible,removed,removalKey:id});
    return p.route.page;
  }
  function changePage(p,restore) {
    const {page,visible,removalKey,removed}=p.route;
    const list=p.book.removed[removalKey]||[];
    if(restore && removed.length) {
      const target=removed.at(-1);
      p.book.removed[removalKey]=list.filter(i=>i!==target);
      return activate(p,target);
    }
    if(!restore && visible>1) p.book.removed[removalKey]=[...list,page];
    return activate(p,page);
  }
  function resolvePage(p,requested) {
    const {book,template:t}=p;
    const base=book.templates[t]??book.defaultSheet;
    if(t==='overview') {
      p.route=overviewRoute(book,base,Number.isSafeInteger(requested)?requested:0);
      return book.positions[t]=p.route.page;
    }
    const size=t==='detail'?1:t==='blank'?300:({wide:5,square:9,portrait:11})[p.ratio];
    const baseRows=book.sheets[base].rows;
    const limited=t==='cover' && book.sheets[base].coverOptions?.limit;
    let count=limited ? 1 : Math.max(1,Math.ceil(baseRows.length/size));
    for(const k of Object.keys(book.pages)) {
      const [name,page]=k.split(':');
      if(name===t) count=Math.max(count,Number(page)+1);
    }
    const page=Math.min(count-1,Math.max(0,requested));
    const override=book.pages[key(t,page)];
    const sheet=override?.sheet??base;
    const rows=book.sheets[sheet].rows;
    const total=rows.length;
    const reverse=!!book.reverse[t];
    const offset=override?Math.min(override.start,Math.max(0,total-1)):page*size;
    const indices=[];
    for(let i=offset;i<Math.min(total,offset+size);i++)
      indices.push(reverse&&!override?total-1-i:i);
    if(reverse&&override) indices.reverse();
    const start=indices[0]??rows.length;
    p.route={page,count,size,sheet,base,start,override,indices,total,reverse};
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
  window.PosterSheets={attach,activate,changePage,bind,worksheets,normalize,rankOf,overviewSettings};
})();
