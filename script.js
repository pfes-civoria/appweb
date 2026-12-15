const toggle=document.querySelector('.menu-toggle');
const nav=document.querySelector('.nav');
if(toggle&&nav){
  toggle.addEventListener('click',()=>{
    const open=nav.classList.toggle('open');
    toggle.setAttribute('aria-expanded',String(open));
  });
  nav.querySelectorAll('a').forEach(a=>a.addEventListener('click',()=>{
    nav.classList.remove('open');
    toggle.setAttribute('aria-expanded','false');
  }));
}

// Renderizador Markdown sencillo y seguro para los comunicados del PFES.
function appendInlineMarkdown(parent, text){
  const pattern=/\*\*(.+?)\*\*|\*(.+?)\*/g;
  let last=0, match;
  while((match=pattern.exec(text))!==null){
    if(match.index>last) parent.append(document.createTextNode(text.slice(last,match.index)));
    const el=document.createElement(match[1]?'strong':'em');
    el.textContent=match[1]||match[2];
    parent.append(el);
    last=pattern.lastIndex;
  }
  if(last<text.length) parent.append(document.createTextNode(text.slice(last)));
}
function renderMarkdown(container, markdown){
  const lines=String(markdown||'').replace(/\r/g,'').split('\n');
  let paragraph=[];
  const flush=()=>{
    if(!paragraph.length)return;
    const p=document.createElement('p');
    appendInlineMarkdown(p,paragraph.join(' '));
    container.append(p);
    paragraph=[];
  };
  for(const line of lines){
    const trimmed=line.trim();
    if(!trimmed){flush();continue;}
    const heading=trimmed.match(/^(#{1,3})\s+(.+)$/);
    if(heading){
      flush();
      const h=document.createElement(heading[1].length===1?'h3':heading[1].length===2?'h4':'h5');
      appendInlineMarkdown(h,heading[2]);
      container.append(h);
    }else if(/^[-*]\s+/.test(trimmed)){
      flush();
      let list=container.lastElementChild;
      if(!list||list.tagName!=='UL'){
        list=document.createElement('ul');
        container.append(list);
      }
      const li=document.createElement('li');
      appendInlineMarkdown(li,trimmed.replace(/^[-*]\s+/,''));
      list.append(li);
    }else{
      paragraph.push(trimmed);
    }
  }
  flush();
}
(async function loadNews(){
  const target=document.getElementById('news-list');
  if(!target)return;
  try{
    const response=await fetch('data/news.json',{cache:'no-store'});
    if(!response.ok)throw new Error('No se pudo cargar actualidad');
    const data=await response.json();
    const items=(Array.isArray(data.items)?data.items:[])
      .filter(item=>item&&item.published===true)
      .sort((a,b)=>(b.date||'').localeCompare(a.date||''));
    if(!items.length)return;
    target.replaceChildren();
    for(const item of items){
      const article=document.createElement('article');
      article.className='news-placeholder';
      const date=document.createElement('div');
      date.className='news-date';
      const parsed=new Date((item.date||'')+'T12:00:00');
      date.textContent=Number.isNaN(parsed.getTime())?'PFES':
        new Intl.DateTimeFormat('es-ES',{day:'2-digit',month:'short',year:'numeric'})
          .format(parsed).replaceAll('.','').toUpperCase();
      const content=document.createElement('div');
      const category=document.createElement('span');
      category.className='news-category';
      category.textContent=(item.category||'COMUNICADO').toUpperCase();
      const heading=document.createElement('h3');
      heading.textContent=item.title||'Comunicado del PFES';
      const summary=document.createElement('p');
      summary.textContent=item.summary||'';
      content.append(category,heading,summary);
      if(item.body){
        const details=document.createElement('details');
        details.className='news-details';
        const summaryToggle=document.createElement('summary');
        summaryToggle.textContent='Leer comunicado completo';
        const body=document.createElement('div');
        body.className='news-body';
        renderMarkdown(body,item.body);
        details.append(summaryToggle,body);
        content.append(details);
      }
      article.append(date,content);
      target.append(article);
    }
  }catch(error){
    console.warn('Actualidad PFES:',error);
  }
})();